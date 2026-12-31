// Directory capabilities come from the CLI or a local NSOpenPanel.
// Descendants are single components, always resolved from a directory FD.
#import <Foundation/Foundation.h>
#include <fcntl.h>
#include <dirent.h>
#include <sys/stat.h>
#include <unistd.h>

static int directory(int parent, const char *name, bool create) {
    if (!name || !*name || !strcmp(name, ".") || !strcmp(name, "..") || strchr(name, '/')) return -1;
    if (create && mkdirat(parent, name, 0700) && errno != EEXIST) return -1;
    return openat(parent, name, O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC | O_RDONLY);
}

static bool regular(int fd, struct stat *info) {
    return !fstat(fd, info) && S_ISREG(info->st_mode) && info->st_nlink == 1;
}

static bool writeAll(int fd, const uint8_t *src, size_t n) {
    while (n > 0) {
        ssize_t count = write(fd, src, n);
        if (count < 0 && errno == EINTR) continue;
        if (count <= 0) return false;
        n -= count;
        src += count;
    }
    return fsync(fd) == 0;
}

static bool identity(int fd, const uint8_t *pkg, size_t n) {
    const char *name = ".droidless-package";
    int file = openat(fd, name, O_WRONLY | O_CLOEXEC | O_CREAT | O_EXCL | O_NOFOLLOW, 0600);
    if (file >= 0) {
        bool ok = writeAll(file, pkg, n);
        close(file);
        return ok;
    }
    if (errno != EEXIST) return false;
    file = openat(fd, name, O_RDONLY | O_CLOEXEC | O_NOFOLLOW | O_NONBLOCK);
    if (file < 0) return false;
    struct stat info;
    uint8_t marker[256];
    bool ok = regular(file, &info) && info.st_size == (off_t)n &&
        read(file, marker, sizeof(marker)) == (ssize_t)n && !memcmp(pkg, marker, n);
    close(file);
    return ok;
}

uint32_t droidless_directory(const uint8_t *path, size_t n) {
    if (!n || n >= PATH_MAX || memchr(path, 0, n)) return 0;
    char name[PATH_MAX] = {0};
    memcpy(name, path, n);
    return (uint32_t)(open(name, O_DIRECTORY | O_RDONLY | O_CLOEXEC | O_NOFOLLOW) + 1);
}

uint32_t droidless_root(const uint8_t *dir, size_t len, const uint8_t *pkg, size_t n) {
    @autoreleasepool {
        if (!n || n > 255 || memchr(pkg, 0, n) || (len && memchr(dir, 0, len))) return 0;
        NSString *base = len ? [[NSString alloc] initWithBytes:dir length:len encoding:NSUTF8StringEncoding] :
            [NSHomeDirectory() stringByAppendingPathComponent:@"Library/Application Support/DROIDLESS/apps"];
        if (!base.length || ![NSFileManager.defaultManager createDirectoryAtPath:base
            withIntermediateDirectories:YES attributes:@{NSFilePosixPermissions: @0700} error:nil]) return 0;
        int root = open(base.fileSystemRepresentation, O_DIRECTORY | O_RDONLY | O_CLOEXEC | O_NOFOLLOW);
        if (root < 0) return 0;
        char package[256] = {0};
        memcpy(package, pkg, n);
        int app = directory(root, package, true);
        close(root);
        if (app < 0) return 0;
        if (!identity(app, pkg, n)) { close(app); return 0; }
        return (uint32_t)app + 1;
    }
}

void droidless_release_root(uint32_t token) { if (token) close((int)token - 1); }

static int readFile(int parent, const char *name, uint8_t *out, size_t n) {
    int fd = openat(parent, name, O_RDONLY | O_NONBLOCK | O_CLOEXEC | O_NOFOLLOW);
    if (fd < 0) return errno == ENOENT ? -2 : -1;
    struct stat info;
    int result = -1;
    if (regular(fd, &info) && info.st_size >= 0 && info.st_size <= INT32_MAX) {
        result = (int)info.st_size;
        if (n && n == (size_t)result) {
            while (n) {
                ssize_t count = read(fd, out, n);
                if (count < 0 && errno == EINTR) continue;
                if (count <= 0) { result = -1; break; }
                n -= count;
                out += count;
            }
        }
    }
    close(fd);
    return result;
}

static int replaceFile(int parent, const char *name, const uint8_t *value, size_t size) {
    struct stat info;
    if (fstatat(parent, name, &info, AT_SYMLINK_NOFOLLOW)) {
        if (errno != ENOENT) return -1;
    } else if (!S_ISREG(info.st_mode) || info.st_nlink != 1) return -1;
    char tmp[64];
    snprintf(tmp, sizeof(tmp), ".dl-%08x%08x", arc4random(), arc4random());
    int fd = openat(parent, tmp, O_CREAT | O_EXCL | O_NOFOLLOW | O_CLOEXEC | O_WRONLY, 0600);
    if (fd < 0) return -1;
    bool ok = writeAll(fd, value, size);
    if (close(fd) || !ok || renameat(parent, tmp, parent, name)) {
        unlinkat(parent, tmp, 0);
        return -1;
    }
    return fsync(parent);
}

static int kind(int parent, const char *name) {
    struct stat info;
    if (fstatat(parent, name, &info, AT_SYMLINK_NOFOLLOW)) return errno == ENOENT ? 0 : -1;
    if (S_ISDIR(info.st_mode)) return 2;
    return S_ISREG(info.st_mode) && info.st_nlink == 1 ? 1 : -1;
}

static int listDir(int parent, const char *name, uint8_t *out, size_t capacity) {
    @autoreleasepool {
        int fd = name ? directory(parent, name, false) : openat(parent, ".", O_DIRECTORY | O_RDONLY | O_CLOEXEC);
        if (fd < 0) return -1;
        DIR *dir = fdopendir(fd);
        if (!dir) { close(fd); return -1; }
        NSMutableArray *names = [NSMutableArray array];
        struct dirent *entry;
        while ((entry = readdir(dir))) {
            const char *item = entry->d_name;
            if (!strcmp(item, ".") || !strcmp(item, "..") || !strncmp(item, ".dl-", 4) || kind(fd, item) <= 0) continue;
            if (!name && (*item == '.' || kind(fd, item) != 1)) continue;
            NSString *str = [NSString stringWithUTF8String:item];
            if (str) [names addObject:str];
            if (names.count > 16384) { closedir(dir); return -1; }
        }
        closedir(dir);
        [names sortUsingSelector:@selector(compare:)];
        NSData *bytes = [NSJSONSerialization dataWithJSONObject:names options:0 error:nil];
        if (!bytes) return -1;
        if (capacity == bytes.length) memcpy(out, bytes.bytes, bytes.length);
        return (int)bytes.length;
    }
}

int32_t droidless_io(uint32_t token, uint32_t op, const uint8_t *path, size_t n,
                     const uint8_t *data, size_t size, uint8_t *out, size_t capacity) {
    if (!token || !n || n > 1024 || path[0] == '.' || memchr(path, 0, n)) return -1;
    char copy[1025] = {0};
    memcpy(copy, path, n);
    char *name = copy, *slash;
    int fd = dup((int)token - 1);
    if (fd < 0) return -1;
    if (op == 6 || op == 7) {
        int result = op == 6 ? listDir(fd, NULL, out, capacity) :
            (strchr(name, '/') ? -1 : readFile(fd, name, out, capacity));
        close(fd);
        return result;
    }
    while ((slash = strchr(name, '/'))) {
        *slash = 0;
        int next = directory(fd, name, op == 2 || op == 3);
        int err = errno;
        close(fd);
        if (next < 0) return err == ENOENT ? -2 : -1;
        fd = next;
        name = slash + 1;
    }
    int result = -1;
    if (*name && strcmp(name, ".") && strcmp(name, "..")) {
        if (op == 1) result = readFile(fd, name, out, capacity);
        if (op == 2) result = replaceFile(fd, name, data, size);
        if (op == 3) {
            int child = directory(fd, name, true);
            if (child >= 0) { close(child); result = 0; }
        }
        if (op == 4) result = kind(fd, name);
        if (op == 5) result = listDir(fd, name, out, capacity);
        if (op == 8 && name != copy) {
            int type = kind(fd, name);
            if (type > 0) result = unlinkat(fd, name, type == 2 ? AT_REMOVEDIR : 0);
        }
    }
    close(fd);
    return result;
}
