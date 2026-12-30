// Loaded only by the benchmark into fresh release processes. Exercise AppKit targets
// without timing mouse travel, key animation or accessibility polling.
#import <AppKit/AppKit.h>
#import <QuartzCore/QuartzCore.h>
#include <time.h>
#include <stdlib.h>

#define verify(condition, ...) do { if (!(condition)) { \
    fprintf(stderr, "%s\n", [NSString stringWithFormat:__VA_ARGS__].UTF8String); _Exit(1); \
} } while (0)

static uint64_t now(void) { return clock_gettime_nsec_np(CLOCK_UPTIME_RAW); }

static void present(NSWindow *window) {
    [window displayIfNeeded];
    [CATransaction flush];
}

static void replay(uint64_t start) {
    NSWindow *window = nil;
    for (NSWindow *candidate in NSApp.windows) {
        if (candidate.visible && [candidate.title hasSuffix:@" — DROIDLESS"]) window = candidate;
    }
    verify(window, @"No guest window");
    present(window);
    uint64_t first = now() - start;
    NSMutableDictionary<NSString *, NSButton *> *buttons = [NSMutableDictionary dictionary];
    NSString *keys = NSProcessInfo.processInfo.environment[@"DROIDLESS_KEYS"];
    NSString *initial = NSProcessInfo.processInfo.environment[@"DROIDLESS_INITIAL"] ?: @"";
    NSTextField *display = nil;
    for (NSView *view in window.contentView.subviews) {
        if ([view isKindOfClass:NSButton.class] && !view.hidden) {
            NSButton *button = (NSButton *)view;
            if (button.enabled) buttons[button.title] = button;
        }
        if ([view isKindOfClass:NSTextField.class] && !view.hidden &&
            [((NSTextField *)view).stringValue isEqualToString:initial]) display = (NSTextField *)view;
    }
    verify(display && (initial.length || buttons.count == 17), @"Incomplete first frame (%@, %@)", initial, buttons.allKeys);
    verify(keys.length, @"Missing DROIDLESS_KEYS");
    NSMutableArray *states = [NSMutableArray array];
    uint64_t elapsed = 0;
    for (NSUInteger i = 0; i < keys.length; ++i) {
        NSString *key = [keys substringWithRange:NSMakeRange(i, 1)];
        NSButton *button = buttons[key];
        verify(button && button.action && button.target, @"Missing button %@", key);
        uint64_t before = now();
        BOOL sent = [button sendAction:button.action to:button.target];
        present(window);
        elapsed += now() - before;
        verify(sent, @"Button action rejected");
        if ([key isEqualToString:@"＋"]) {
            int fields = 0;
            for (NSView *v in window.contentView.subviews) {
                if ([v isKindOfClass:NSTextField.class] && !v.hidden && ((NSTextField *)v).editable) fields++;
            }
            verify(fields == 2, @"Expected a note title and body");
            [states addObject:@"editor"];
        } else {
            verify(!display.hidden, @"Lost calculator display");
            [states addObject:display.stringValue];
        }
    }
    NSDictionary *result = @{@"first_ns": @(first), @"actions_ns": @(elapsed), @"displays": states};
    NSData *data = [NSJSONSerialization dataWithJSONObject:result options:0 error:NULL];
    [[NSFileHandle fileHandleWithStandardOutput] writeData:data];
    [window performClose:nil];
}

__attribute__((constructor))
static void measure(void) {
    uint64_t start = now();
    @autoreleasepool {
        [NSNotificationCenter.defaultCenter addObserverForName:NSApplicationDidFinishLaunchingNotification
            object:nil queue:nil usingBlock:^(__unused NSNotification *note) {
                dispatch_async(dispatch_get_main_queue(), ^{ replay(start); });
            }];
    }
}
