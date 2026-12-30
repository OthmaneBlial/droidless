// Test-only event source. Post mouse and keyboard events to this process's
// window queue, including AppKit hit testing, tracking and the field editor.
#import <AppKit/AppKit.h>

// Report a failed expectation to the test process without a macOS crash dialog.
#define verify(condition, ...) do { if (!(condition)) { \
    fprintf(stderr, "%s\n", [NSString stringWithFormat:__VA_ARGS__].UTF8String); _Exit(1); \
} } while (0)

static void step(NSWindow *window, NSArray *steps, NSUInteger i) {
    NSWindow *root = window;
    for (NSWindow *panel in root.childWindows) {
        if (panel.delegate && [panel.delegate class] == [root.delegate class]) window = panel;
    }
    NSView *surface = window.contentView;
    if (i == steps.count) {
        verify(root == window, @"Dialog still open at end of replay");
        [root performClose:nil];
        return;
    }
    id action = steps[i];
    NSString *click = action[@"click"];
    NSNumber *input = action[@"focus"];
    if (action[@"menu"]) {
        NSMenu *options = [NSApp.mainMenu itemWithTitle:@"Options"].submenu;
        [options.delegate menuNeedsUpdate:options];
        NSMenuItem *item = [options itemWithTitle:action[@"menu"]];
        verify(item && item.enabled && [NSApp sendAction:item.action to:item.target from:item],
               @"Missing or disabled option %@", action);
    } else if (click || input || action[@"image"]) {
        NSView *found = nil;
        NSInteger index = input.integerValue;
        for (NSView *v in surface.subviews) {
            if (v.hidden || NSIsEmptyRect(v.frame)) continue;
            if ((click && [v.accessibilityLabel isEqualToString:click]) ||
                (input && [v isKindOfClass:NSTextField.class] && ((NSTextField *)v).editable && index-- == 0) ||
                (action[@"image"] && [v isKindOfClass:NSImageView.class] && ((NSImageView *)v).image)) {
                found = v;
                break;
            }
        }
        verify(found, @"Missing control %@", action);
        if (getenv("DROIDLESS_CONTROL_ACTIONS")) {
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
            NSPoint point = [found convertPoint:NSMakePoint(NSMidX(found.bounds), NSMidY(found.bounds)) toView:nil];
            for (int k = 0; k < 2; k++) {
                [NSApp postEvent:[NSEvent mouseEventWithType:k ? NSEventTypeLeftMouseUp : NSEventTypeLeftMouseDown
                    location:point modifierFlags:0 timestamp:NSProcessInfo.processInfo.systemUptime
                    windowNumber:window.windowNumber context:nil eventNumber:i clickCount:1 pressure:k ? 0 : 1] atStart:NO];
            }
        }
    } else if (action[@"type"] && getenv("DROIDLESS_CONTROL_ACTIONS")) {
        NSTextView *editor = (id)window.firstResponder;
        verify([editor isKindOfClass:NSTextView.class], @"Expected field editor");
        [editor insertText:action[@"type"] replacementRange:NSMakeRange(editor.string.length, 0)];
    } else if (action[@"type"] || action[@"back"]) {
        NSString *text = action[@"type"] ?: @"\x1b";
        for (NSUInteger j = 0; j < text.length; ++j) {
            NSString *key = [text substringWithRange:NSMakeRange(j, 1)];
            for (int k = 0; k < 2; k++) {
                [NSApp postEvent:[NSEvent keyEventWithType:k ? NSEventTypeKeyUp : NSEventTypeKeyDown
                    location:NSZeroPoint modifierFlags:0 timestamp:NSProcessInfo.processInfo.systemUptime
                    windowNumber:window.windowNumber context:nil characters:key charactersIgnoringModifiers:key
                    isARepeat:NO keyCode:action[@"back"] ? 53 : 0] atStart:NO];
            }
        }
    } else if (action[@"images"]) {
        int count = 0;
        for (NSView *v in surface.subviews) {
            if (v.hidden || ![v isKindOfClass:NSImageView.class]) continue;
            NSImage *image = ((NSImageView *)v).image;
            if (image.valid && image.size.width > 0 && image.size.height > 0) ++count;
        }
        verify(count == [action[@"images"] intValue], @"Expected %@ decoded images, found %d", action, count);
    } else if (action[@"expect"]) {
        NSMutableArray *labels = [NSMutableArray array];
        for (NSView *v in surface.subviews) {
            if (v.hidden) continue;
            if ([v isKindOfClass:NSTextField.class]) [labels addObject:((NSTextField *)v).stringValue];
        }
        verify([labels containsObject:action[@"expect"]], @"Expected %@ in %@ (%@)", action, labels, window.title);
        printf("PASS %s\n", [action[@"expect"] UTF8String]);
    } else {
        verify(NO, @"Unknown test action %@", action);
    }
    int delay = [action[@"wait_ms"] intValue] ?: 100;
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
