// Test-only event source. Post mouse and keyboard events to this process's
// window queue, including AppKit hit testing, tracking and the field editor.
#import <AppKit/AppKit.h>

// Report a failed expectation to the test process without a macOS crash dialog.
#define verify(condition, ...) do { if (!(condition)) { \
    fprintf(stderr, "%s\n", [NSString stringWithFormat:__VA_ARGS__].UTF8String); _Exit(1); \
} } while (0)

// Feed the same precise deltas to the responder without moving the system pointer.
@interface TestWheel : NSObject
@property NSPoint locationInWindow;
@property CGFloat scrollingDeltaX, scrollingDeltaY;
@property BOOL hasPreciseScrollingDeltas;
@end
@implementation TestWheel
@end

static void step(NSWindow *window, NSArray *steps, NSUInteger i) {
    NSWindow *root = window;
    for (NSWindow *panel in root.childWindows) {
        if (panel.delegate && [panel.delegate class] == [root.delegate class]) window = panel;
    }
    NSView *surface = window.contentView;
    if (i == steps.count) {
        verify(![steps.lastObject[@"closes"] boolValue], @"Expected the Activity to close");
        verify(root == window, @"Dialog still open at end of replay");
        [root performClose:nil];
        return;
    }
    id action = steps[i];
    NSString *click = action[@"click"];
    NSNumber *input = action[@"focus"];
    if (action[@"type"] && [action[@"replace"] boolValue]) {
        NSTextView *editor = (id)window.firstResponder;
        verify([editor isKindOfClass:NSTextView.class], @"Expected field editor");
        [editor selectAll:nil];
    }
    if (action[@"choose"]) {
        NSInteger index = [action[@"choose"][0] integerValue], value = [action[@"choose"][1] integerValue];
        NSControl *control = nil;
        for (NSView *v in surface.subviews) {
            if (v.hidden || !([v isKindOfClass:NSPopUpButton.class] || [v isKindOfClass:NSSlider.class])) continue;
            if (index-- == 0) { control = (id)v; break; }
        }
        verify(control.enabled, @"Missing choice %@", action);
        if ([control isKindOfClass:NSPopUpButton.class]) {
            verify([(NSPopUpButton *)control selectItemWithTag:value], @"Invalid item %@", action);
        } else {
            control.integerValue = value;
            verify(control.integerValue == value, @"Invalid progress %@", action);
        }
        verify([control sendAction:control.action to:control.target], @"No callback for %@", action);
    } else if (action[@"menu"]) {
        NSMenu *options = [NSApp.mainMenu itemWithTitle:@"Options"].submenu;
        [options.delegate menuNeedsUpdate:options];
        NSMenuItem *item = [options itemWithTitle:action[@"menu"]];
        verify(item && item.enabled && [NSApp sendAction:item.action to:item.target from:item],
               @"Missing or disabled option %@", action);
    } else if (action[@"background"]) {
        NSView *base = surface.subviews.firstObject;
        verify(base.layer.backgroundColor, @"Missing background %@", action);
        NSColor *c = [[NSColor colorWithCGColor:base.layer.backgroundColor] colorUsingColorSpace:NSColorSpace.sRGBColorSpace];
        NSString *argb = [NSString stringWithFormat:@"%02x%02x%02x%02x", (int)lround(c.alphaComponent*255),
            (int)lround(c.redComponent*255), (int)lround(c.greenComponent*255), (int)lround(c.blueComponent*255)];
        verify([argb isEqualToString:action[@"background"]], @"Expected %@, saw %@", action, argb);
        printf("PASS %s\n", argb.UTF8String);
    } else if (action[@"scroll"]) {
        NSArray *p = action[@"scroll"];
        TestWheel *wheel = [TestWheel new];
        wheel.locationInWindow = [surface convertPoint:NSMakePoint([p[0] doubleValue], [p[1] doubleValue]) toView:nil];
        wheel.scrollingDeltaY = -[p[2] doubleValue];
        wheel.hasPreciseScrollingDeltas = YES;
        [surface scrollWheel:(NSEvent *)wheel];
    } else if (action[@"swipe"] || action[@"hold"]) {
        NSArray *p = action[@"swipe"] ?: action[@"hold"];
        int duration = action[@"hold"] ? [p[2] intValue] : 75;
        for (int k = 0; k < 4; ++k) {
            if (action[@"hold"] && k != 0 && k != 3) continue;
            dispatch_after(dispatch_time(DISPATCH_TIME_NOW, k * duration * NSEC_PER_MSEC / 3), dispatch_get_main_queue(), ^{
                double t = k / 3.0;
                NSPoint point = action[@"hold"] ? NSMakePoint([p[0] doubleValue],[p[1] doubleValue]) :
                                     NSMakePoint([p[0] doubleValue]*(1-t) + [p[2] doubleValue]*t,
                                            [p[1] doubleValue]*(1-t) + [p[3] doubleValue]*t);
                NSEventType event = k == 0 ? NSEventTypeLeftMouseDown : k == 3 ? NSEventTypeLeftMouseUp : NSEventTypeLeftMouseDragged;
                [NSApp postEvent:[NSEvent mouseEventWithType:event location:[surface convertPoint:point toView:nil]
                    modifierFlags:0 timestamp:NSProcessInfo.processInfo.systemUptime windowNumber:window.windowNumber
                    context:nil eventNumber:i clickCount:1 pressure:k == 3 ? 0 : 1] atStart:NO];
            });
        }
    } else if (click || input || action[@"image"] || action[@"tap"]) {
        NSView *found = nil;
        NSInteger index = input.integerValue;
        NSArray *tap = action[@"tap"];
        NSPoint point = NSMakePoint([tap[0] doubleValue],[tap[1] doubleValue]);
        for (NSView *v in surface.subviews) {
            if (v.hidden || NSIsEmptyRect(v.frame)) continue;
            BOOL actionable = [v isKindOfClass:NSButton.class] || v.gestureRecognizers.count;
            if (tap && actionable && NSPointInRect(point,v.frame)) found = v;
            if ((click && actionable && ([v.accessibilityLabel isEqualToString:click] ||
                    ([v isKindOfClass:NSButton.class] && [((NSButton *)v).title isEqualToString:click]))) ||
                (input && [v isKindOfClass:NSTextField.class] && ((NSTextField *)v).editable && index-- == 0) ||
                (action[@"image"] && [v isKindOfClass:NSImageView.class] && ((NSImageView *)v).image)) {
                found = v;
                break;
            }
        }
        verify(found, @"Missing control %@", action);
        // A non-key window can discard the initial click before a gesture recognizer sees it.
        if (getenv("DROIDLESS_CONTROL_ACTIONS") || (!input && ![found isKindOfClass:NSButton.class])) {
            if (input) {
                verify([window makeFirstResponder:found], @"Cannot edit %@", action);
            } else if ([found isKindOfClass:NSButton.class]) {
                NSButton *button = (id)found;
                verify(button.enabled && [button sendAction:button.action to:button.target], @"Disabled %@", action);
            } else {
                NSGestureRecognizer *tap = nil;
                for (NSGestureRecognizer *recognizer in found.gestureRecognizers) {
                    if (recognizer.action == NSSelectorFromString(@"cellClicked:")) { tap = recognizer; break; }
                }
                verify(tap && tap.enabled && [NSApp sendAction:tap.action to:tap.target from:tap], @"Missing target %@", action);
            }
        } else {
            point = tap ? [surface convertPoint:point toView:nil] :
                [found convertPoint:NSMakePoint(NSMidX(found.bounds), NSMidY(found.bounds)) toView:nil];
            for (int k = 0; k < 2; k++) {
                [NSApp postEvent:[NSEvent mouseEventWithType:k ? NSEventTypeLeftMouseUp : NSEventTypeLeftMouseDown
                    location:point modifierFlags:0 timestamp:NSProcessInfo.processInfo.systemUptime
                    windowNumber:window.windowNumber context:nil eventNumber:i clickCount:1 pressure:k ? 0 : 1] atStart:NO];
            }
        }
    } else if (action[@"type"] && getenv("DROIDLESS_CONTROL_ACTIONS")) {
        NSTextView *editor = (id)window.firstResponder;
        verify([editor isKindOfClass:NSTextView.class], @"Expected field editor");
        if ([action[@"append"] boolValue]) editor.selectedRange = NSMakeRange(editor.string.length,0);
        [editor insertText:action[@"type"] replacementRange:editor.selectedRange];
    } else if (action[@"type"] || action[@"keys"] || action[@"back"]) {
        NSString *text = action[@"type"] ?: action[@"keys"] ?: @"\x1b";
        for (NSUInteger j = 0; j < text.length; ++j) {
            NSString *key = [text substringWithRange:NSMakeRange(j, 1)];
            for (int k = 0; k < 2; k++) {
                [NSApp postEvent:[NSEvent keyEventWithType:k ? NSEventTypeKeyUp : NSEventTypeKeyDown
                    location:NSZeroPoint modifierFlags:0 timestamp:NSProcessInfo.processInfo.systemUptime
                    windowNumber:window.windowNumber context:nil characters:key charactersIgnoringModifiers:key
                    isARepeat:NO keyCode:action[@"back"] ? 53 : 0] atStart:NO];
            }
        }
    } else if (action[@"keyBackground"]) {
        NSButton *key = nil;
        for (NSView *v in surface.subviews) {
            if ([v isKindOfClass:NSButton.class] && [[(NSButton *)v title] isEqualToString:action[@"keyBackground"]]) key = (NSButton *)v;
        }
        static __weak NSImage *first;
        NSImage *background = [key valueForKey:@"backgroundBitmap"];
        verify(key && key.imagePosition == NSNoImage && background.valid, @"Missing key background %@", action);
        if (action[@"reuse"]) verify(background == first, @"Unchanged key background was decoded again");
        first = background;
    } else if (action[@"icons"]) {
        int count = 0;
        for (NSView *v in surface.subviews) {
            if (v.hidden || ![v isKindOfClass:NSButton.class]) continue;
            if ([(NSButton *)v imagePosition] == NSNoImage) continue;
            NSImage *image = ((NSButton *)v).image;
            if (image.valid && image.size.width > 0 && image.size.height > 0) ++count;
        }
        verify(count == [action[@"icons"] intValue], @"Expected %@ button icons, found %d", action, count);
    } else if (action[@"images"]) {
        static NSData *previous;
        int count = 0;
        for (NSView *v in surface.subviews) {
            if (v.hidden || ![v isKindOfClass:NSImageView.class]) continue;
            NSImage *image = ((NSImageView *)v).image;
            if (action[@"pixels"] || action[@"changed"]) {
                verify(image.valid && image.size.width > 0 && image.size.height > 0, @"Invalid image %@", action);
                NSData *data = image.TIFFRepresentation;
                if (action[@"changed"]) verify(previous && ![previous isEqualToData:data], @"Unchanged pixels %@", action);
                previous = data;
                NSBitmapImageRep *bitmap = [NSBitmapImageRep imageRepWithData:data];
                for (NSArray *sample in action[@"pixels"]) {
                    NSInteger x = [sample[0] integerValue] * bitmap.pixelsWide / image.size.width;
                    NSInteger y = [sample[1] integerValue] * bitmap.pixelsHigh / image.size.height;
                    verify(x >= 0 && x < bitmap.pixelsWide && y >= 0 && y < bitmap.pixelsHigh, @"Bad pixel %@", sample);
                    NSColor *c = [[bitmap colorAtX:x y:y] colorUsingColorSpace:NSColorSpace.sRGBColorSpace];
                    BOOL white = c.alphaComponent > .95 && c.redComponent > .95 && c.greenComponent > .95 && c.blueComponent > .95;
                    verify(c && ([sample[2] boolValue] ? white : c.alphaComponent < .05), @"Pixel %@ was %@", sample, c);
                }
            }
            if (action[@"picture"]) {
                NSImage *expected = [[NSImage alloc] initWithContentsOfFile:action[@"picture"]];
                verify(expected.valid && [image.TIFFRepresentation isEqualToData:expected.TIFFRepresentation],
                       @"Displayed image differs from %@", action[@"picture"]);
            }
            if (image.valid && image.size.width > 0 && image.size.height > 0) ++count;
        }
        verify(count == [action[@"images"] intValue], @"Expected %@ decoded images, found %d", action, count);
    } else if (action[@"expect"]) {
        if (action[@"title"]) verify([window.title hasPrefix:action[@"title"]], @"Wrong title %@", window.title);
        NSArray *allowed = [action[@"expect"] isKindOfClass:NSArray.class] ? action[@"expect"] : nil;
        NSMutableArray *labels = [NSMutableArray array];
        for (NSView *v in surface.subviews) {
            if (v.hidden) continue;
            if (action[@"scrolled_to_end"] && (NSMinY(v.frame) >= 0 ||
                fabs(NSMaxY(v.frame)-NSHeight(surface.bounds)) > 1)) continue;
            if (action[@"checked"]) {
                if ([v isKindOfClass:NSButton.class] &&
                    ([v.accessibilityRole isEqualToString:NSAccessibilityCheckBoxRole] ||
                     [v.accessibilityRole isEqualToString:NSAccessibilityRadioButtonRole]) &&
                    (((NSButton *)v).state == NSControlStateValueOn) == [action[@"checked"] boolValue])
                    [labels addObject:((NSButton *)v).title];
                continue;
            }
            if (action[@"error"] && ![(v.toolTip ?: @"") isEqualToString:action[@"error"]]) continue;
            if (!allowed && !action[@"strike"] && [v isKindOfClass:NSButton.class] &&
                ![v isKindOfClass:NSPopUpButton.class] &&
                (!action[@"font"] || ((NSButton *)v).font.pointSize == [action[@"font"] doubleValue])) {
                [labels addObject:((NSButton *)v).title];
            }
            if ([v isKindOfClass:NSTextField.class] &&
                (!allowed || !((NSTextField *)v).editable) &&
                (!action[@"font"] || ((NSTextField *)v).font.pointSize == [action[@"font"] doubleValue])) {
                if (action[@"strike"]) {
                    NSAttributedString *s = ((NSTextField *)v).attributedStringValue;
                    BOOL strike = s.length && [[s attribute:NSStrikethroughStyleAttributeName atIndex:0 effectiveRange:NULL] boolValue];
                    if (strike != [action[@"strike"] boolValue]) continue;
                }
                [labels addObject:((NSTextField *)v).stringValue];
            }
        }
        NSUInteger matches = 0;
        for (NSString *label in labels) {
            if (allowed) {
                if ([allowed containsObject:label]) ++matches;
            } else if ([action[@"contains"] boolValue] ? [label containsString:action[@"expect"]] : [label isEqualToString:action[@"expect"]]) ++matches;
        }
        verify(action[@"count"] ? matches == [action[@"count"] unsignedIntegerValue] : matches > 0, @"Expected %@ in %@ (%@)", action, labels, window.title);
        printf("PASS %s\n", [[action[@"expect"] description] UTF8String]);
    } else {
        verify(NO, @"Unknown test action %@", action);
    }
    int delay = [action[@"wait_ms"] intValue] ?: (action[@"swipe"] ? 260 : 100);
    if (action[@"hold"]) delay += [action[@"hold"][2] intValue];
    dispatch_after(dispatch_time(DISPATCH_TIME_NOW, delay*NSEC_PER_MSEC), dispatch_get_main_queue(), ^{
        step(root, steps, i+1);
    });
}

__attribute__((constructor))
static void start(void) {
    @autoreleasepool {
        [NSNotificationCenter.defaultCenter addObserverForName:NSApplicationDidFinishLaunchingNotification
            object:nil queue:nil usingBlock:^(__unused NSNotification *note) {
                dispatch_async(dispatch_get_main_queue(), ^{
                    NSString *json = NSProcessInfo.processInfo.environment[@"DROIDLESS_ACTIONS"];
                    NSArray *steps = [NSJSONSerialization JSONObjectWithData:[json dataUsingEncoding:NSUTF8StringEncoding]
                        options:0 error:NULL];
                    verify(steps.count, @"Expected DROIDLESS_ACTIONS");
                    for (NSWindow *w in NSApp.windows) {
                        if (w.visible && [w.title hasSuffix:@" — DROIDLESS"]) { step(w, steps, 0); return; }
                    }
                    verify(NO, @"No guest window");
                });
            }];
    }
}
