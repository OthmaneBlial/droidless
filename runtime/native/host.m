// The same frame and event protocol is used in the browser.
#import "macos.m"
#import <UniformTypeIdentifiers/UniformTypeIdentifiers.h>

extern uint32_t droidless_directory(const uint8_t *, size_t);
extern void droidless_release_root(uint32_t);
extern bool droidless_time(uint64_t, uint64_t, bool);
extern uint32_t droidless_event(uint64_t, const uint8_t *, size_t, uint64_t, const uint8_t *, size_t);
extern uint32_t droidless_effect(uint64_t, uint64_t, uint8_t *, size_t);
extern uint32_t droidless_image(uint64_t, uint64_t, uint8_t *, size_t);
extern uint32_t droidless_read(uint64_t, uint8_t *, size_t);

typedef struct {
    uint64_t session;
    void *window;
    int status;
    bool picker, consumed;
    uint64_t keyTarget;
    double origin, wake;
    NSMutableDictionary<NSNumber *, NSSound *> *sounds;
    NSMapTable<NSNumber *, NSImage *> *images;
} Surface;

static void drawNode(Surface *s, NSDictionary *node, size_t parentTarget, double alpha) {
    NSDictionary *v = node[@"view"], *r = node[@"rect"];
    if ([v[@"visible"] intValue] != 0) return;
    NSString *description = v[@"content_description"];
    if (!description.length) description = v[@"hint"];
    NativeView view = {
        .handle = [node[@"handle"] unsignedLongLongValue],
        .kind = [node[@"control"] unsignedIntValue],
        .checkRole = v[@"check_role"], .checked = [v[@"checked"] boolValue],
        .enabled = [v[@"enabled"] boolValue], .editable = [v[@"editable"] boolValue],
        .paint_flags = [v[@"paint_flags"] unsignedIntValue],
        .tab_stop = [node[@"tabStop"] floatValue],
        .foreground = [node[@"foreground"] unsignedIntValue],
        .background = [v[@"background"] unsignedIntValue],
        .has_background = [v[@"has_background"] boolValue] || [v[@"background"] unsignedIntValue] != 0,
        .gravity = [v[@"gravity"] unsignedIntValue],
        .key_listener = s->keyTarget == [node[@"handle"] unsignedLongLongValue],
        .image_scale = [v[@"image_scale"] intValue],
        .background_image = [node[@"backgroundImage"] boolValue],
        .input = node[@"input"], .hint = v[@"hint"],
        .choice = node[@"choice"], .radius = [v[@"radius"] floatValue],
        .stroke = [v[@"stroke"] unsignedIntValue], .stroke_width = [v[@"stroke_width"] floatValue],
        .x = [r[@"x"] floatValue], .y = [r[@"y"] floatValue],
        .width = [r[@"width"] floatValue], .height = [r[@"height"] floatValue],
        .font_family = [v[@"font_family"] unsignedIntValue], .font_style = [v[@"font_style"] unsignedIntValue],
        .text_size = [v[@"text_size"] floatValue], .alpha = alpha * [v[@"alpha"] floatValue],
        .text = [v[@"text"] UTF8String], .error_text = [v[@"error_text"] UTF8String],
        .description = description.length ? description.UTF8String : NULL,
        .click_target = [node[@"target"] unsignedLongLongValue] ?: parentTarget,
    };
    for (int i = 0; i < 4; ++i) view.padding[i] = [v[@"padding"][i] floatValue];
    NSDictionary *clips = node[@"clips"];
    if (clips) {
        view.has_clips = true;
        NSArray *keys = @[@"x", @"y", @"width", @"height"];
        for (int i = 0; i < 4; ++i) {
            view.paint_clip[i] = [clips[@"paint"][keys[i]] floatValue];
            view.input_clip[i] = [clips[@"input"][keys[i]] floatValue];
        }
    }
    uint64_t bitmap = [v[@"image"] unsignedLongLongValue];
    // Bitmap handles are unique per session. A recycled bitmap reports zero length.
    // The controls own the decoded image for exactly as long as they display it.
    __attribute__((objc_precise_lifetime)) NSImage *image = nil;
    size_t length = bitmap ? droidless_image(s->session, bitmap, NULL, 0) : 0;
    if (length && length <= 16 * 1024 * 1024) {
        image = [s->images objectForKey:@(bitmap)];
        if (!image) {
            NSMutableData *data = [NSMutableData dataWithLength:length];
            if (droidless_image(s->session, bitmap, data.mutableBytes, length) == length) {
                image = [[NSImage alloc] initWithData:data];
                if (image) [s->images setObject:image forKey:@(bitmap)];
                if (getenv("DROIDLESS_NATIVE_TRACE")) fprintf(stderr, "native decode bitmap=%llu bytes=%zu\n", bitmap, length);
            }
        }
        view.image = image;
    }
    dl_view(s->window, &view);
    for (NSDictionary *child in node[@"children"]) drawNode(s, child, view.click_target, view.alpha);
}

static bool playEffects(Surface *s, NSArray *handles) {
    if (!handles.count) return true;
    for (NSNumber *key in s->sounds.allKeys) {
        if (!s->sounds[key].playing) [s->sounds removeObjectForKey:key];
    }
    for (NSNumber *key in handles) {
        if (s->sounds[key]) continue;
        size_t n = droidless_effect(s->session, key.unsignedLongLongValue, NULL, 0);
        if (!n || n > 128 * 1024) return false;
        NSMutableData *data = [NSMutableData dataWithLength:n];
        if (droidless_effect(s->session, key.unsignedLongLongValue, data.mutableBytes, n) != n) return false;
        NSSound *sound = [[NSSound alloc] initWithData:data];
        if (!sound || sound.duration <= 0) return false;
        if (getenv("DROIDLESS_BACKGROUND")) continue;
        if (s->sounds.count >= 8 || ![sound play]) return false;
        s->sounds[key] = sound;
    }
    return true;
}

static int refresh(Surface *s, bool options) {
    uint32_t size = droidless_read(s->session, NULL, 0);
    NSMutableData *data = [NSMutableData dataWithLength:size];
    NSDictionary *frame = size && droidless_read(s->session, data.mutableBytes, size) == size ?
        [NSJSONSerialization JSONObjectWithData:data options:0 error:NULL] : nil;
    if (!frame || frame[@"error"]) {
        // Blood owns the diagnostic, including the guest stack and APK path.
        s->status = frame ? 2 : 1;
        return 0;
    }
    if ([frame[@"trace"] length]) fputs([frame[@"trace"] UTF8String], stderr);
    s->consumed = [frame[@"keyConsumed"] boolValue];
    s->keyTarget = [frame[@"keyTarget"] unsignedLongLongValue];
    s->picker = [frame[@"picker"] boolValue];
    if ([frame[@"exit"] intValue] != 0) {
        fprintf(stderr, "DROIDLESS: guest exited with code %d\n", [frame[@"exit"] intValue]);
        s->status = 1;
    }
    if (frame[@"tree"] == NSNull.null && !s->picker) return 0;
    if (!playEffects(s, frame[@"effects"])) {
        fprintf(stderr, "DROIDLESS: could not play packaged audio effect\n");
        s->status = 1;
        return 0;
    }
    if (!s->origin) s->origin = NSProcessInfo.processInfo.systemUptime - [frame[@"now"] doubleValue] / 1000;
    s->wake = [frame[@"wake"] longLongValue] < 0 ? 0 :
        s->origin + ([frame[@"now"] doubleValue] + [frame[@"wake"] doubleValue]) / 1000;
    NSString *title = [frame[@"label"] stringByAppendingString:@" — DROIDLESS"];
    if (options) {
        dl_menu_clear(s->window);
        for (NSDictionary *item in frame[@"menu"]) {
            dl_menu_item(s->window, [item[@"handle"] unsignedLongLongValue], [item[@"title"] UTF8String],
                         [item[@"enabled"] boolValue], [item[@"checked"] boolValue]);
        }
        if (![frame[@"menu"] count]) dl_menu_item(s->window, 0, "No options", 0, 0);
    }
    NSDictionary *dialog = frame[@"dialog"];
    BOOL touch = [frame[@"touch"] boolValue], tracking = [frame[@"tracking"] boolValue];
    dl_dialog_begin_frame(s->window);
    dl_begin(s->window, title.UTF8String, !dialog && touch, !dialog && tracking);
    id page = dialog ? frame[@"underlay"] : frame[@"tree"];
    if (page != NSNull.null) drawNode(s, page, 0, 1);
    dl_end(s->window);
    if (dialog) {
        Surface panel = *s;
        panel.window = dl_dialog(s->window, [dialog[@"handle"] unsignedLongLongValue],
                                 [dialog[@"width"] floatValue], [dialog[@"height"] floatValue]);
        dl_begin(panel.window, [dialog[@"title"] UTF8String], touch, tracking);
        drawNode(&panel, frame[@"tree"], 0, 1);
        dl_end(panel.window);
    }
    dl_dialog_end_frame(s->window);
    return 1;
}

static int receive(void *context, uint32_t kind, size_t handle, const char *text, const NativeMotion *motion) {
    char point[80];
    Surface *s = context;
    if (s->status) return 0;
    const char *op;
    switch (kind) {
        case 1: op = "click"; break;
        case 2: op = "input"; break;
        case 3: op = "key-down"; break;
        case 4: op = "key-up"; break;
        case 5: op = "--back"; break;
        case 10: op = "focus"; break;
        case 13: op = "choose"; break;
        case 14: op = "wheel"; break;
        case 11: op = "close"; break;
        case 12: op = "outside"; break;
        case 6:
            if (s->picker) {
                s->picker = false;
                char *path = NULL;
                int result = dl_choose_directory(s->window, &path);
                uint32_t token = path ? droidless_directory((const uint8_t *)path, strlen(path)) : 0;
                dl_free_path(path);
                if (result < 0 || (result > 0 && !token)) {
                    fprintf(stderr, "DROIDLESS: cannot open selected folder\n");
                    s->status = 1;
                    return 0;
                }
                const char *action = token ? "--documents" : "--cancel-documents";
                droidless_event(s->session, (const uint8_t *)action, strlen(action), token, NULL, 0);
                droidless_release_root(token);
                return refresh(s, kind == 8) ? 2 : 0;
            }
            if (!s->wake || NSProcessInfo.processInfo.systemUptime < s->wake) return 1;
            op = "tick"; break;
        case 7:
            if (!motion) return 0;
            op = "touch";
            handle = motion->action;
            snprintf(point, sizeof(point), "%.6f,%.6f", motion->x, motion->y);
            text = point;
            break;
        case 8: op = "menu"; break;
        case 9: op = "select"; break;
        default: return 1;
    }
    uint64_t elapsed = (uint64_t)(1000 * MAX(0, NSProcessInfo.processInfo.systemUptime - s->origin));
    if (!droidless_time(s->session, elapsed, dl_has_window_focus(s->window))) { s->status = 1; return 0; }
    droidless_event(s->session, (const uint8_t *)op, strlen(op), handle, (const uint8_t *)text, text ? strlen(text) : 0);
    if (!refresh(s, kind == 8)) return 0;
    return (kind == 3 || kind == 4) && !s->consumed ? 1 : 2;
}

// Finder launches the bundle without arguments. Keep CLI invocations non-modal.
int32_t droidless_pick_apk(uint8_t *out, size_t capacity) {
    @autoreleasepool {
        if (![NSBundle.mainBundle.bundleIdentifier isEqualToString:@"org.droidless.desktop"]) return -1;
        if (getenv("DROIDLESS_BACKGROUND")) return 0;
        [NSApplication sharedApplication];
        [NSApp setActivationPolicy:NSApplicationActivationPolicyRegular];
        [NSApp activateIgnoringOtherApps:YES];
        NSOpenPanel *panel = [NSOpenPanel openPanel];
        panel.title = @"Open an Android app";
        panel.message = @"Choose an APK you trust. Droidless runs a subset of Android without an Android sandbox.";
        panel.allowedContentTypes = @[[UTType typeWithFilenameExtension:@"apk"]];
        if ([panel runModal] != NSModalResponseOK) return 0;
        NSData *path = [panel.URL.path dataUsingEncoding:NSUTF8StringEncoding];
        if (!path.length || path.length > capacity) return -2;
        memcpy(out, path.bytes, path.length);
        return (int32_t)path.length;
    }
}

bool droidless_retry(const uint8_t *message, size_t length) {
    @autoreleasepool {
        if (getenv("DROIDLESS_BACKGROUND")) return false;
        NSAlert *alert = [NSAlert new];
        alert.messageText = @"Droidless couldn’t run this APK";
        alert.informativeText = [[NSString alloc] initWithBytes:message length:length encoding:NSUTF8StringEncoding];
        [alert addButtonWithTitle:@"Choose Another APK…"];
        [alert addButtonWithTitle:@"Close"].keyEquivalent = @"\033";
        return [alert runModal] == NSAlertFirstButtonReturn;
    }
}

int32_t droidless_window(uint64_t session, uint32_t width, uint32_t height) {
    @autoreleasepool {
        Surface s = { .session = session, .sounds = [NSMutableDictionary dictionary],
                      .images = [NSMapTable strongToWeakObjectsMapTable] };
        s.window = dl_open("Droidless", width, height, &s, receive, 0);
        DroidlessHost *host = (__bridge DroidlessHost *)s.window;
        host.window.appearance = [NSAppearance appearanceNamed:NSAppearanceNameAqua];
        if (refresh(&s, false)) dl_run(s.window);
        for (NSSound *sound in s.sounds.allValues) [sound stop];
        dl_destroy(s.window);
        return s.status;
    }
}
