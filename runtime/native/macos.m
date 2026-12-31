// AppKit only. No Android framework, browser, or emulator is linked here.
#import <AppKit/AppKit.h>
#import <QuartzCore/QuartzCore.h>
#include <stdint.h>
#include <stdlib.h>
#include <string.h>
#import "macos-font.h"

typedef struct { uint64_t time; int32_t action; float x, y; } NativeMotion;
typedef int (*Callback)(void *, uint32_t, size_t, const char *, const NativeMotion *);
typedef struct {
    size_t handle;
    uint32_t kind, enabled, editable, visible, foreground, background, has_background, gravity, key_listener;
    int32_t image_scale;
    BOOL background_image;
    __unsafe_unretained NSDictionary *choice, *input;
    __unsafe_unretained NSString *hint;
    __unsafe_unretained NSString *checkRole;
    BOOL checked;
    float radius, stroke_width, tab_stop;
    uint32_t stroke;
    uint32_t font_family, font_style, paint_flags;
    float x, y, width, height, text_size, alpha, padding[4];
    uint32_t has_clips;
    float paint_clip[4], input_clip[4];
    const char *text;
    const char *description;
    const char *error_text;
    size_t click_target;
    __unsafe_unretained NSImage *image;
} NativeView;

static NSFont *viewFont(const NativeView *node) {
    return droidlessFont(node->font_family, node->font_style, node->text_size);
}

@interface FlippedView : NSView
@end
@implementation FlippedView
- (BOOL)isFlipped { return YES; }
@end

static void wheelInput(NSView *surface, NSEvent *event);

@interface DroidlessSurface : FlippedView
@property NSMapTable<NSView *,NSValue *> *inputClips;
@property NSMapTable<NSView *,NSValue *> *paintClips;
@end
@implementation DroidlessSurface
- (void)scrollWheel:(NSEvent *)event { wheelInput(self, event); }
- (NSView *)hitTest:(NSPoint)point {
    NSPoint local = [self convertPoint:point fromView:self.superview];
    if (self.hidden || !NSPointInRect(local, self.bounds)) return nil;
    for (NSView *child in self.subviews.reverseObjectEnumerator) {
        NSValue *clip = [self.inputClips objectForKey:child];
        if (clip && !NSPointInRect(local, clip.rectValue)) continue;
        NSView *hit = [child hitTest:local];
        if (hit) return hit;
    }
    return self;
}
@end

static void clipView(NSView *view, NSRect clip) {
    // Keep the control frame intact: cropping its frame would reflow text and images.
    CAShapeLayer *mask = [CAShapeLayer layer];
    mask.frame = view.bounds;
    NSRect local = [view convertRect:clip fromView:view.superview];
    CGPathRef path = CGPathCreateWithRect(local, NULL);
    mask.path = path;
    CGPathRelease(path);
    view.layer.mask = mask;
}

@interface DroidlessForeground : FlippedView
@end
@implementation DroidlessForeground
- (NSView *)hitTest:(NSPoint)point { (void)point; return nil; }
@end

@interface DroidlessImage : NSImageView
@property int32_t scaleType;
@property NSEdgeInsets contentPadding;
@end
@implementation DroidlessImage
- (BOOL)isFlipped { return YES; }
- (void)drawRect:(NSRect)dirty {
    (void)dirty;
    NSImage *image = self.image;
    if (!image || image.size.width <= 0 || image.size.height <= 0) return;
    NSEdgeInsets padding = self.contentPadding;
    NSRect content = NSMakeRect(self.bounds.origin.x+padding.left, self.bounds.origin.y+padding.top,
        self.bounds.size.width-padding.left-padding.right, self.bounds.size.height-padding.top-padding.bottom);
    if (content.size.width <= 0 || content.size.height <= 0) return;
    CGFloat scale = MIN(content.size.width / image.size.width, content.size.height / image.size.height);
    if (self.scaleType == 5) scale = 1;
    if (self.scaleType == 6) scale = MAX(content.size.width / image.size.width, content.size.height / image.size.height);
    if (self.scaleType == 7) scale = MIN(1, scale);
    NSSize size = self.scaleType == 1 ? content.size : NSMakeSize(image.size.width * scale, image.size.height * scale);
    CGFloat alignment = self.scaleType == 2 ? 0 : (self.scaleType == 4 ? 1 : .5);
    NSRect target = NSMakeRect(content.origin.x + (content.size.width - size.width) * alignment,
                              content.origin.y + (content.size.height - size.height) * alignment, size.width, size.height);
    [NSGraphicsContext saveGraphicsState];
    [[NSBezierPath bezierPathWithRect:content] addClip];
    [image drawInRect:target fromRect:NSZeroRect operation:NSCompositingOperationSourceOver fraction:1 respectFlipped:YES hints:nil];
    [NSGraphicsContext restoreGraphicsState];
}
@end

@interface DroidlessClick : NSClickGestureRecognizer
@property size_t handle;
@end
@implementation DroidlessClick
@end

@interface DroidlessHost : NSObject <NSWindowDelegate, NSTextFieldDelegate, NSMenuDelegate>
@property NSWindow *window;
@property NSMenu *options;
@property NSMutableDictionary<NSNumber *,NSView *> *views;
@property NSMutableSet<NSNumber *> *touched;
@property NSMutableOrderedSet<NSView *> *drawOrder;
@property NSMutableDictionary<NSNumber *,NSView *> *foregrounds;
@property NSMutableSet<NSNumber *> *foregroundTouched;
@property void *context;
@property Callback callback;
@property BOOL running;
@property BOOL drawing;
@property size_t keyTarget;
@property BOOL touchEnabled;
@property BOOL touchTracking;
@property double clockOffset;
@property NativeMotion lastMotion;
@property NSMutableDictionary<NSNumber *,DroidlessHost *> *dialogs;
@property NSMutableSet<NSNumber *> *dialogTouched;
@property (weak) DroidlessHost *owner;
@property (weak) DroidlessHost *activeDialog;
@property size_t dialogHandle;
- (void)clicked:(NSControl *)sender;
- (void)cellClicked:(DroidlessClick *)sender;
- (void)quit:(id)sender;
@end

static BOOL acceptsInput(DroidlessHost *host) {
    DroidlessHost *owner = host.owner ?: host;
    return owner.running && (owner.activeDialog ?: owner) == host;
}

static void wheelInput(NSView *surface, NSEvent *event) {
    DroidlessHost *host = (DroidlessHost *)surface.window.delegate;
    if (!acceptsInput(host) || host.drawing) return;
    NSPoint p = [surface convertPoint:event.locationInWindow fromView:nil];
    CGFloat unit = event.hasPreciseScrollingDeltas ? 1 : 38;
    char data[128];
    snprintf(data, sizeof(data), "%.3f,%.3f,%.3f,%.3f", p.x, p.y,
             -event.scrollingDeltaX * unit, -event.scrollingDeltaY * unit);
    if (!host.callback(host.context, 14, 0, data, NULL)) (host.owner ?: host).running = NO;
}

static NSColor *color(uint32_t argb);
@interface DroidlessButton : NSButton
@property (strong) NSImage *backgroundBitmap;
@end
@implementation DroidlessButton
- (void)drawRect:(NSRect)dirty {
    if (self.backgroundBitmap) {
        [self.backgroundBitmap drawInRect:self.bounds fromRect:NSZeroRect operation:NSCompositingOperationSourceOver
            fraction:self.highlighted ? .65 : 1 respectFlipped:YES hints:nil];
    }
    [super drawRect:dirty];
}
@end
@interface DroidlessLabelCell : NSTextFieldCell
@property unsigned verticalGravity;
@end
@implementation DroidlessLabelCell
- (void)drawInteriorWithFrame:(NSRect)frame inView:(NSView *)view {
    if (!self.editable && (self.verticalGravity == 16 || self.verticalGravity == 80)) {
        CGFloat height = ceil([self cellSizeForBounds:frame].height);
        if (height < frame.size.height) {
            frame.origin.y += floor((frame.size.height - height) * (self.verticalGravity == 16 ? .5 : 1));
            frame.size.height = height;
        }
    }
    [super drawInteriorWithFrame:frame inView:view];
}
@end
@interface DroidlessTextField : NSTextField
@property BOOL decorated;
@property BOOL selectOnFocus;
@property unsigned highlight;
@end
@implementation DroidlessTextField
- (NSView *)hitTest:(NSPoint)point {
    // A display label can cover a button underneath it in a RelativeLayout.
    return self.editable || self.gestureRecognizers.count ? [super hitTest:point] : nil;
}
- (BOOL)becomeFirstResponder {
    DroidlessHost *host = (DroidlessHost *)self.delegate;
    // Focus callbacks redraw the tree; never reenter the VM while applying native controls.
    if (host.drawing || !acceptsInput(host)) return NO;
    if (![super becomeFirstResponder]) return NO;
    if (!self.editable) return YES;
    int result = host.running ? host.callback(host.context, 10, (size_t)self.tag, NULL, NULL) : 0;
    if (!result) (host.owner ?: host).running = NO;
    if (result != 2) { [self abortEditing]; return NO; }
    if (self.selectOnFocus) [self.currentEditor selectAll:nil];
    NSTextView *editor = (NSTextView *)self.currentEditor;
    if ([editor isKindOfClass:NSTextView.class]) {
        NSMutableDictionary *selection = editor.selectedTextAttributes.mutableCopy;
        selection[NSBackgroundColorAttributeName] = self.highlight ? color(self.highlight) : NSColor.selectedTextBackgroundColor;
        editor.selectedTextAttributes = selection;
    }
    return YES;
}
@end

@implementation DroidlessHost
- (void)quit:(id)sender { (void)sender; self.running = NO; }
- (void)clicked:(NSControl *)sender {
    if (!acceptsInput(self)) return;
    if (!self.callback(self.context, 1, (size_t)sender.tag, NULL, NULL)) (self.owner ?: self).running = NO;
}
- (void)choiceChanged:(NSControl *)sender {
    if (!acceptsInput(self)) return;
    NSInteger value = [sender isKindOfClass:NSPopUpButton.class] ?
        [(NSPopUpButton *)sender selectedItem].tag : lround(sender.doubleValue);
    if (!self.callback(self.context, 13, (size_t)sender.tag, @(value).stringValue.UTF8String, NULL)) (self.owner ?: self).running = NO;
}
- (void)cellClicked:(DroidlessClick *)sender {
    if (!acceptsInput(self)) return;
    if (!self.callback(self.context, 1, sender.handle, NULL, NULL)) (self.owner ?: self).running = NO;
}
- (void)menuNeedsUpdate:(NSMenu *)menu {
    if (menu != self.options || !self.running) return;
    if (self.activeDialog) {
        [menu removeAllItems];
        [menu addItemWithTitle:@"Dialog active" action:NULL keyEquivalent:@""].enabled = NO;
        return;
    }
    if (!self.callback(self.context, 8, 0, NULL, NULL)) {
        self.running = NO;
        [menu cancelTracking];
    }
}
- (void)optionSelected:(NSMenuItem *)sender {
    if (!acceptsInput(self)) return;
    if (self.running && !self.callback(self.context, 9, (size_t)sender.tag, NULL, NULL)) (self.owner ?: self).running = NO;
}
- (void)controlTextDidChange:(NSNotification *)notification {
    if (!acceptsInput(self)) return;
    NSTextField *field = notification.object;
    if (!self.callback(self.context, 2, (size_t)field.tag, field.stringValue.UTF8String, NULL)) (self.owner ?: self).running = NO;
}
- (BOOL)windowShouldClose:(NSWindow *)sender {
    (void)sender;
    DroidlessHost *dialog = self.dialogHandle ? self : self.activeDialog;
    if (dialog) {
        DroidlessHost *owner = dialog.owner;
        if (owner.running && !owner.callback(owner.context, 11, dialog.dialogHandle, NULL, NULL)) owner.running = NO;
        return NO;
    }
    self.running = NO;
    return YES;
}
- (void)windowDidResignKey:(NSNotification *)notification {
    (void)notification;
    if (self.touchTracking && self.running && !self.drawing) {
        self.touchTracking = NO;
        NativeMotion motion = self.lastMotion;
        motion.action = 3;
        motion.time = (uint64_t)(MAX(0.0, NSProcessInfo.processInfo.systemUptime + self.clockOffset) * 1000.0);
        if (!self.callback(self.context, 7, 0, NULL, &motion)) (self.owner ?: self).running = NO;
    }
}
@end

static NSColor *color(uint32_t argb) {
    return [NSColor colorWithSRGBRed:((argb>>16)&255)/255.0 green:((argb>>8)&255)/255.0 blue:(argb&255)/255.0 alpha:((argb>>24)&255)/255.0];
}

void *dl_open(const char *title, float width, float height, void *context, Callback callback, uint64_t uptime) {
    [NSApplication sharedApplication];
    const BOOL background = getenv("DROIDLESS_BACKGROUND") != NULL;
    [NSApp setActivationPolicy:background ? NSApplicationActivationPolicyAccessory : NSApplicationActivationPolicyRegular];
    NSMenu *menu = [NSMenu new];
    NSMenuItem *appItem = [NSMenuItem new];
    [menu addItem:appItem];
    NSMenu *appMenu = [[NSMenu alloc] initWithTitle:@"DROIDLESS"];
    NSMenuItem *quit = [appMenu addItemWithTitle:@"Quit DROIDLESS" action:@selector(quit:) keyEquivalent:@"q"];
    appItem.submenu = appMenu;
    NSMenuItem *editItem = [[NSMenuItem alloc] initWithTitle:@"Edit" action:NULL keyEquivalent:@""];
    NSMenu *editMenu = [[NSMenu alloc] initWithTitle:@"Edit"];
    [editMenu addItemWithTitle:@"Cut" action:@selector(cut:) keyEquivalent:@"x"];
    [editMenu addItemWithTitle:@"Copy" action:@selector(copy:) keyEquivalent:@"c"];
    [editMenu addItemWithTitle:@"Paste" action:@selector(paste:) keyEquivalent:@"v"];
    [editMenu addItemWithTitle:@"Select All" action:@selector(selectAll:) keyEquivalent:@"a"];
    editItem.submenu = editMenu;
    [menu addItem:editItem];
    NSApp.mainMenu = menu;
    DroidlessHost *host = [DroidlessHost new];
    quit.target = host;
    host.context = context;
    host.callback = callback;
    host.clockOffset = uptime / 1000.0 - NSProcessInfo.processInfo.systemUptime;
    host.running = YES;
    NSMenuItem *optionsItem = [[NSMenuItem alloc] initWithTitle:@"Options" action:NULL keyEquivalent:@""];
    host.options = [[NSMenu alloc] initWithTitle:@"Options"];
    host.options.autoenablesItems = NO;
    [host.options addItemWithTitle:@"No options" action:NULL keyEquivalent:@""].enabled = NO;
    optionsItem.submenu = host.options;
    [menu addItem:optionsItem];
    host.views = [NSMutableDictionary new];
    host.touched = [NSMutableSet new];
    host.foregrounds = [NSMutableDictionary new];
    host.foregroundTouched = [NSMutableSet new];
    host.dialogs = [NSMutableDictionary new];
    host.dialogTouched = [NSMutableSet new];
    host.window = [[NSWindow alloc] initWithContentRect:NSMakeRect(0,0,width,height)
        styleMask:NSWindowStyleMaskTitled|NSWindowStyleMaskClosable|NSWindowStyleMaskMiniaturizable
        backing:NSBackingStoreBuffered defer:NO];
    host.window.title = [NSString stringWithUTF8String:title];
    host.window.releasedWhenClosed = NO;
    host.window.delegate = host;
    host.window.contentView = [[DroidlessSurface alloc] initWithFrame:NSMakeRect(0,0,width,height)];
    [host.window center];
    if (background) {
        host.window.alphaValue = 0;
        host.window.ignoresMouseEvents = YES;
        [host.window orderBack:nil];
    } else {
        [host.window makeKeyAndOrderFront:nil];
        [NSApp activateIgnoringOtherApps:YES];
    }
    [NSApp finishLaunching];
    if (getenv("DROIDLESS_NATIVE_TRACE")) fprintf(stderr, "native window %ld visible=%d frame=%s\n", (long)host.window.windowNumber, host.window.visible, NSStringFromRect(host.window.frame).UTF8String);
    return (__bridge_retained void *)host;
}

int dl_has_window_focus(void *opaque) {
    DroidlessHost *host = (__bridge DroidlessHost *)opaque;
    return (host.activeDialog ?: host).window.isKeyWindow;
}
size_t dl_active_dialog_handle(void *opaque) {
    DroidlessHost *host = (__bridge DroidlessHost *)opaque;
    return host.activeDialog.dialogHandle;
}
void dl_dialog_begin_frame(void *opaque) {
    DroidlessHost *host = (__bridge DroidlessHost *)opaque;
    [host.dialogTouched removeAllObjects];
    host.activeDialog = nil;
}
void *dl_dialog(void *opaque, size_t handle, float width, float height) {
    DroidlessHost *owner = (__bridge DroidlessHost *)opaque;
    NSNumber *key = @(handle);
    DroidlessHost *host = owner.dialogs[key];
    if (!host) {
        host = [DroidlessHost new];
        host.owner = owner;
        host.dialogHandle = handle;
        host.context = owner.context;
        host.callback = owner.callback;
        host.clockOffset = owner.clockOffset;
        host.running = YES;
        host.drawing = YES;
        host.views = [NSMutableDictionary new];
        host.touched = [NSMutableSet new];
        host.foregrounds = [NSMutableDictionary new];
        host.foregroundTouched = [NSMutableSet new];
        host.window = [[NSPanel alloc] initWithContentRect:NSMakeRect(0,0,width,height)
            styleMask:NSWindowStyleMaskTitled|NSWindowStyleMaskClosable
            backing:NSBackingStoreBuffered defer:NO];
        host.window.releasedWhenClosed = NO;
        host.window.delegate = host;
        host.window.contentView = [[DroidlessSurface alloc] initWithFrame:NSMakeRect(0,0,width,height)];
        NSRect parent = owner.window.frame;
        [host.window setFrameOrigin:NSMakePoint(NSMidX(parent)-host.window.frame.size.width/2,
            NSMidY(parent)-host.window.frame.size.height/2)];
        if (getenv("DROIDLESS_BACKGROUND")) {
            host.window.alphaValue = 0;
            host.window.ignoresMouseEvents = YES;
        }
        [owner.window addChildWindow:host.window ordered:NSWindowAbove];
        owner.dialogs[key] = host;
    }
    host.drawing = YES;
    [host.window setContentSize:NSMakeSize(width,height)];
    [owner.dialogTouched addObject:key];
    owner.activeDialog = host;
    return (__bridge void *)host;
}
void dl_dialog_end_frame(void *opaque) {
    DroidlessHost *owner = (__bridge DroidlessHost *)opaque;
    // Applying the frame may change first responder; never reenter the VM from that transition.
    owner.drawing = YES;
    for (DroidlessHost *host in owner.dialogs.allValues) host.drawing = YES;
    for (NSNumber *key in owner.dialogs.allKeys) {
        if ([owner.dialogTouched containsObject:key]) continue;
        DroidlessHost *host = owner.dialogs[key];
        host.running = NO;
        host.window.delegate = nil;
        [owner.window removeChildWindow:host.window];
        [host.window close];
        [owner.dialogs removeObjectForKey:key];
    }
    NSWindow *window = (owner.activeDialog ?: owner).window;
    if (!getenv("DROIDLESS_BACKGROUND") && NSApp.isActive && !window.isKeyWindow) [window makeKeyAndOrderFront:nil];
    owner.drawing = NO;
    for (DroidlessHost *host in owner.dialogs.allValues) host.drawing = NO;
}
void dl_begin(void *opaque, const char *title, uint32_t touchEnabled, uint32_t touchActive) {
    DroidlessHost *host = (__bridge DroidlessHost *)opaque;
    host.drawing = YES;
    host.window.title = [NSString stringWithUTF8String:title];
    host.touchEnabled = touchEnabled != 0;
    if (!host.touchEnabled || !touchActive) host.touchTracking = NO;
    [host.touched removeAllObjects];
    host.drawOrder = [NSMutableOrderedSet orderedSet];
    [host.foregroundTouched removeAllObjects];
    host.keyTarget = 0;
}
void dl_view(void *opaque, const NativeView *node) {
    DroidlessHost *host = (__bridge DroidlessHost *)opaque;
    NSNumber *key = @(node->handle);
    [host.touched addObject:key];
    if (node->key_listener && !host.keyTarget) host.keyTarget = node->handle;
    NSView *view = host.views[key];
    if (!view) {
        if (node->kind == 1) {
            NSButton *button = [DroidlessButton buttonWithTitle:@"" target:host action:@selector(clicked:)];
            button.bezelStyle = NSBezelStyleRegularSquare;
            button.buttonType = !node->checkRole.length ? NSButtonTypeMomentaryPushIn :
                [node->checkRole isEqualToString:@"radio"] ? NSButtonTypeRadio : NSButtonTypeSwitch;
            if (node->checkRole.length) button.accessibilityRole = [node->checkRole isEqualToString:@"radio"]
                ? NSAccessibilityRadioButtonRole : NSAccessibilityCheckBoxRole;
            view = button;
        } else if (node->kind == 2 || node->kind == 3) {
            NSTextField *text = [DroidlessTextField new];
            text.cell = [DroidlessLabelCell new];
            text.delegate = host;
            text.bezeled = NO;
            text.drawsBackground = YES;
            view = text;
        } else if (node->kind == 4) {
            NSImageView *image = [DroidlessImage new];
            image.imageScaling = NSImageScaleProportionallyUpOrDown;
            view = image;
        } else if (node->kind == 5) {
            NSSlider *slider = [NSSlider sliderWithTarget:host action:@selector(choiceChanged:)];
            slider.continuous = NO;
            view = slider;
        } else if (node->kind == 6) {
            NSPopUpButton *picker = [[NSPopUpButton alloc] initWithFrame:NSZeroRect pullsDown:NO];
            picker.target = host;
            picker.action = @selector(choiceChanged:);
            view = picker;
        } else {view = [FlippedView new];}
        host.views[key] = view;
        [host.window.contentView addSubview:view];
    }
    [host.drawOrder addObject:view];
    view.frame = NSMakeRect(node->x,node->y,node->width,node->height);
    view.hidden = node->visible != 0;
    view.alphaValue = node->alpha;
    view.wantsLayer = YES;
    DroidlessSurface *surface = (DroidlessSurface *)host.window.contentView;
    if (!surface.inputClips) surface.inputClips = [NSMapTable weakToStrongObjectsMapTable];
    if (!surface.paintClips) surface.paintClips = [NSMapTable weakToStrongObjectsMapTable];
    if (node->has_clips) {
        NSRect clip = NSMakeRect(node->paint_clip[0],node->paint_clip[1],node->paint_clip[2],node->paint_clip[3]);
        clipView(view, clip);
        [surface.paintClips setObject:[NSValue valueWithRect:clip] forKey:view];
        [surface.inputClips setObject:[NSValue valueWithRect:NSMakeRect(node->input_clip[0],node->input_clip[1],node->input_clip[2],node->input_clip[3])] forKey:view];
    } else {
        view.layer.mask = nil;
        [surface.inputClips removeObjectForKey:view];
        [surface.paintClips removeObjectForKey:view];
    }
    BOOL surfaceControl = (node->kind == 1 && !node->checkRole.length) || node->kind == 3 || node->kind == 6;
    NSColor *backing = node->has_background ? color(node->background) :
        (surfaceControl ? color(0xfff6f7fa) : NSColor.clearColor);
    view.layer.backgroundColor = backing.CGColor;
    NSString *text = [NSString stringWithUTF8String:node->text];
    NSString *description = node->description ? [NSString stringWithUTF8String:node->description] : nil;
    view.accessibilityLabel = description;
    NSString *error = node->error_text && node->error_text[0] ? [NSString stringWithUTF8String:node->error_text] : nil;
    view.toolTip = error;
    view.accessibilityHelp = error;
    view.layer.borderWidth = error ? 2 : node->stroke_width;
    view.layer.borderColor = error ? NSColor.systemRedColor.CGColor : color(node->stroke).CGColor;
    NSImage *image = node->image;
    view.layer.cornerRadius = node->radius;
    if (node->choice) {
        NSControl *control = (NSControl *)view;
        control.enabled = node->enabled;
        control.tag = node->handle;
        NSInteger low = [node->choice[@"min"] integerValue], value = [node->choice[@"current"] integerValue];
        if (node->kind == 5) {
            NSSlider *slider = (id)view;
            slider.minValue = low;
            slider.maxValue = [node->choice[@"max"] integerValue];
            slider.integerValue = value;
        } else {
            NSPopUpButton *picker = (id)view;
            NSArray *labels = node->choice[@"labels"];
            if (![picker.itemTitles isEqual:labels] || picker.itemArray.firstObject.tag != low) {
                [picker removeAllItems];
                for (NSString *label in labels) {
                    NSMenuItem *item = [[NSMenuItem alloc] initWithTitle:label action:NULL keyEquivalent:@""];
                    item.tag = low++;
                    [picker.menu addItem:item];
                }
            }
            [picker selectItemWithTag:value];
        }
    } else if ([view isKindOfClass:[NSButton class]]) {
        DroidlessButton *button = (DroidlessButton *)view;
        button.tag = (NSInteger)(node->click_target ?: node->handle);
        button.enabled = node->enabled != 0;
        button.font = viewFont(node);
        button.title = text;
        if (node->checkRole.length) {
            button.appearance = [NSAppearance appearanceNamed:color(node->foreground).brightnessComponent > .75
                ? NSAppearanceNameDarkAqua : NSAppearanceNameAqua];
            button.state = node->checked ? NSControlStateValueOn : NSControlStateValueOff;
            button.enabled = button.enabled && node->click_target;
        } else {
            button.backgroundBitmap = node->background_image ? image : nil;
            if (node->background_image) image = nil;
            button.image = image;
            button.imagePosition = image ? (text.length ? NSImageLeading : NSImageOnly) : NSNoImage;
            button.bordered = !node->has_background && !button.backgroundBitmap;
        }
        button.layer.cornerRadius = node->radius ?: (node->has_background ? 5 : 0);
        button.attributedTitle = [[NSAttributedString alloc] initWithString:text attributes:@{NSForegroundColorAttributeName:color(node->foreground),NSFontAttributeName:button.font}];
        button.accessibilityLabel = description ?: text;
    } else if ([view isKindOfClass:[NSTextField class]]) {
        DroidlessTextField *field = (DroidlessTextField *)view;
        field.tag = (NSInteger)node->handle;
        field.enabled = node->enabled != 0;
        ((DroidlessLabelCell *)field.cell).verticalGravity = node->gravity & 112;
        field.editable = node->editable != 0;
        if (field.editable) {
            field.selectOnFocus = [node->input[@"select"] boolValue];
            field.highlight = [node->input[@"highlight"] unsignedIntValue];
            unsigned hint = [node->input[@"hint"] unsignedIntValue];
            field.placeholderAttributedString = [[NSAttributedString alloc] initWithString:node->hint ?: @""
                attributes:@{NSForegroundColorAttributeName:hint ? color(hint) : NSColor.placeholderTextColor}];
        }
        if (!field.editable) field.lineBreakMode = NSLineBreakByWordWrapping;
        field.selectable = node->editable != 0;
        field.font = node->tab_stop && !node->font_family && !(node->font_style & 2)
            ? [NSFont monospacedDigitSystemFontOfSize:node->text_size weight:(node->font_style & 1 ? NSFontWeightBold : NSFontWeightRegular)]
            : viewFont(node);
        field.textColor = color(node->foreground);
        field.backgroundColor = backing;
        field.alignment = (node->gravity&7)==5 ? NSTextAlignmentRight : ((node->gravity&7)==1 ? NSTextAlignmentCenter : NSTextAlignmentLeft);
        if (![field.stringValue isEqualToString:text]) field.stringValue = text;
        field.accessibilityLabel = description ?: text;
        if (!field.editable && (node->paint_flags & 24 || node->tab_stop || field.decorated)) {
            field.decorated = (node->paint_flags & 24) != 0 || node->tab_stop;
            NSMutableAttributedString *value = [field.attributedStringValue mutableCopy];
            NSRange range = NSMakeRange(0, value.length);
            NSMutableParagraphStyle *style = [NSMutableParagraphStyle new];
            style.alignment = field.alignment;
            if (node->tab_stop > 0) {
                style.tabStops = @[];
                style.defaultTabInterval = node->tab_stop;
            }
            [value addAttribute:NSParagraphStyleAttributeName value:style range:range];
            [value removeAttribute:NSStrikethroughStyleAttributeName range:range];
            [value removeAttribute:NSUnderlineStyleAttributeName range:range];
            if (node->paint_flags & 16) [value addAttribute:NSStrikethroughStyleAttributeName value:@1 range:range];
            if (node->paint_flags & 8) [value addAttribute:NSUnderlineStyleAttributeName value:@1 range:range];
            if (![value isEqualToAttributedString:field.attributedStringValue]) field.attributedStringValue = value;
        }
    } else if ([view isKindOfClass:[NSImageView class]]) {
        ((NSImageView *)view).image = image;
        DroidlessImage *nativeImage = (DroidlessImage *)view;
        nativeImage.scaleType = node->image_scale;
        nativeImage.contentPadding = NSEdgeInsetsMake(node->padding[1],node->padding[0],node->padding[3],node->padding[2]);
        [nativeImage setNeedsDisplay:YES];
    }
    if (!node->choice && ![view isKindOfClass:[NSButton class]]) {
        DroidlessClick *click = nil;
        for (NSGestureRecognizer *recognizer in view.gestureRecognizers) {
            if ([recognizer isKindOfClass:[DroidlessClick class]]) {
                click = (DroidlessClick *)recognizer;
                break;
            }
        }
        if (node->click_target && !node->editable) {
            if (!click) {
                click = [[DroidlessClick alloc] initWithTarget:host action:@selector(cellClicked:)];
                [view addGestureRecognizer:click];
            }
            click.handle = node->click_target;
            click.enabled = node->enabled != 0;
        } else if (click) {
            [view removeGestureRecognizer:click];
        }
    }
}
void dl_end(void *opaque) {
    DroidlessHost *host = (__bridge DroidlessHost *)opaque;
    for (NSNumber *key in [host.views.allKeys copy]) {
        if (![host.touched containsObject:key]) {[host.views[key] removeFromSuperview];[host.views removeObjectForKey:key];}
    }
    for (NSNumber *key in host.foregrounds.allKeys) {
        if (![host.foregroundTouched containsObject:key]) {
            [host.foregrounds[key] removeFromSuperview]; [host.foregrounds removeObjectForKey:key];
        }
    }
    // Reorder only our own siblings. AppKit may also have an active field editor.
    NSView *surface = host.window.contentView;
    if (host.drawOrder.count > 1 && surface.subviews.count == host.drawOrder.count &&
        ![surface.subviews isEqualToArray:host.drawOrder.array])
        surface.subviews = host.drawOrder.array;
    host.drawOrder = nil;
    // Initial drawing happens after the caller has installed the returned host pointer.
    host.options.delegate = host;
    host.drawing = NO;
}
void dl_foreground(void *opaque, size_t handle, uint32_t argb, float x, float y, float width, float height, float alpha) {
    DroidlessHost *host = (__bridge DroidlessHost *)opaque;
    NSNumber *key = @(handle);
    NSView *view = host.foregrounds[key];
    if (!view) { view = [DroidlessForeground new]; host.foregrounds[key] = view; }
    [host.foregroundTouched addObject:key];
    [host.drawOrder addObject:view];
    view.frame = NSMakeRect(x,y,width,height);
    view.wantsLayer = YES;
    view.layer.backgroundColor = color(argb).CGColor;
    view.alphaValue = alpha;
    // Foreground is painted after the entire descendant subtree and never captures input.
    [host.window.contentView addSubview:view positioned:NSWindowAbove relativeTo:nil];
    NSValue *clip = [((DroidlessSurface *)host.window.contentView).paintClips objectForKey:host.views[key]];
    if (clip) clipView(view, clip.rectValue); else view.layer.mask = nil;
}
void dl_menu_clear(void *opaque) {
    DroidlessHost *host = (__bridge DroidlessHost *)opaque;
    [host.options removeAllItems];
}
void dl_menu_item(void *opaque, size_t handle, const char *title, uint32_t enabled, uint32_t checked) {
    DroidlessHost *host = (__bridge DroidlessHost *)opaque;
    NSMenuItem *item = [host.options addItemWithTitle:[NSString stringWithUTF8String:title]
        action:@selector(optionSelected:) keyEquivalent:@""];
    item.target = host;
    item.tag = (NSInteger)handle;
    item.enabled = enabled != 0;
    item.state = checked ? NSControlStateValueOn : NSControlStateValueOff;
}
int dl_choose_directory(void *opaque, char **path) {
    DroidlessHost *host = (__bridge DroidlessHost *)opaque;
    *path = NULL;
    if (getenv("DROIDLESS_BACKGROUND")) return 0;
    [host.window makeKeyAndOrderFront:nil];
    NSOpenPanel *panel = [NSOpenPanel openPanel];
    panel.title = @"Choose a folder";
    panel.message = @"Choose a folder to open in this app.";
    panel.canChooseDirectories = YES;
    panel.canChooseFiles = NO;
    panel.allowsMultipleSelection = NO;
    if ([panel runModal] != NSModalResponseOK) return 0;
    const char *selected = panel.URL.fileSystemRepresentation;
    if (!selected) return -1;
    *path = strdup(selected);
    return *path ? 1 : -1;
}
void dl_free_path(char *path) { free(path); }
void dl_run(void *opaque) {
    DroidlessHost *host = (__bridge DroidlessHost *)opaque;
    while (host.running && host.window.visible) {
        @autoreleasepool {
            if (!host.callback(host.context, 6, 0, NULL, NULL)) { host.running = NO; break; }
            NSEvent *event = [NSApp nextEventMatchingMask:NSEventMaskAny untilDate:[NSDate dateWithTimeIntervalSinceNow:0.05] inMode:NSDefaultRunLoopMode dequeue:YES];
            if (event) {
                DroidlessHost *target = [event.window.delegate isKindOfClass:[DroidlessHost class]] ?
                    (DroidlessHost *)event.window.delegate : host;
                if (host.activeDialog) target = host.activeDialog;
                int consumed = 0;
                if (getenv("DROIDLESS_NATIVE_TRACE") && (event.type == NSEventTypeKeyDown || event.type == NSEventTypeKeyUp))
                    fprintf(stderr, "native key type=%lu code=%u modifiers=%lu\n", (unsigned long)event.type, event.keyCode, (unsigned long)event.modifierFlags);
                if ((event.type == NSEventTypeKeyDown || event.type == NSEventTypeKeyUp) && event.keyCode == 53 && !(event.modifierFlags&NSEventModifierFlagCommand)) {
                    if (event.type == NSEventTypeKeyDown && !host.callback(host.context, 5, 0, NULL, NULL)) host.running = NO;
                    consumed = 1;
                } else if (target.keyTarget && (event.type == NSEventTypeKeyDown || event.type == NSEventTypeKeyUp) &&
                           !(event.modifierFlags&NSEventModifierFlagCommand) &&
                           // The active field editor delivers committed text, including composed characters.
                           (![target.window.firstResponder isKindOfClass:NSTextView.class] || event.keyCode == 36)) {
                    int result = host.callback(host.context, event.type == NSEventTypeKeyDown ? 3 : 4, target.keyTarget, event.charactersIgnoringModifiers.UTF8String, NULL);
                    if (!result) host.running = NO;
                    consumed = result == 2;
                }
                if (host.activeDialog && event.window != target.window &&
                    (event.type == NSEventTypeLeftMouseDown || event.type == NSEventTypeLeftMouseDragged || event.type == NSEventTypeLeftMouseUp)) {
                    if (event.type == NSEventTypeLeftMouseDown &&
                        !host.callback(host.context, 12, target.dialogHandle, NULL, NULL)) host.running = NO;
                    consumed = 1;
                } else if (event.window == target.window && (event.type == NSEventTypeLeftMouseDown || event.type == NSEventTypeLeftMouseDragged || event.type == NSEventTypeLeftMouseUp)) {
                    NSPoint point = [target.window.contentView convertPoint:event.locationInWindow fromView:nil];
                    if (event.type == NSEventTypeLeftMouseDown && target.touchEnabled && NSPointInRect(point, target.window.contentView.bounds)) {
                        // NSView hitTest expects its superview coordinates; guest MotionEvent stays in flipped content coordinates.
                        NSPoint hitPoint = [target.window.contentView.superview convertPoint:event.locationInWindow fromView:nil];
                        NSView *hit = [target.window.contentView hitTest:hitPoint];
                        // Keep AppKit's focus and text-selection behavior for editable controls.
                        if (![hit isKindOfClass:NSSlider.class] && ![hit isKindOfClass:NSPopUpButton.class] &&
                            (![hit isKindOfClass:NSTextField.class] || !((NSTextField *)hit).editable)) target.touchTracking = YES;
                    }
                    if (target.touchTracking) {
                        NativeMotion motion = {(uint64_t)(MAX(0.0, event.timestamp + host.clockOffset) * 1000.0),
                            event.type == NSEventTypeLeftMouseDown ? 0 : event.type == NSEventTypeLeftMouseUp ? 1 : 2,
                            (float)point.x, (float)point.y};
                        target.lastMotion = motion;
                        if (getenv("DROIDLESS_NATIVE_TRACE")) fprintf(stderr, "native touch action=%d x=%.1f y=%.1f time=%llu\n", motion.action, motion.x, motion.y, (unsigned long long)motion.time);
                        if (event.type == NSEventTypeLeftMouseUp) target.touchTracking = NO;
                        if (!host.callback(host.context, 7, 0, NULL, &motion)) host.running = NO;
                        consumed = 1;
                    }
                }
                if (!consumed) [NSApp sendEvent:event];
            }
            [NSApp updateWindows];
        }
    }
}
void dl_destroy(void *opaque) {
    DroidlessHost *host = (__bridge_transfer DroidlessHost *)opaque;
    if (getenv("DROIDLESS_NATIVE_TRACE")) fprintf(stderr, "native exit running=%d visible=%d\n", host.running, host.window.visible);
    host.options.delegate = nil;
    [host.dialogTouched removeAllObjects];
    host.activeDialog = nil;
    dl_dialog_end_frame(opaque);
    NSApp.mainMenu = [NSMenu new];
    host.window.delegate = nil;
    [host.window close];
}
