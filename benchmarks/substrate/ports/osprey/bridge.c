#define _POSIX_C_SOURCE 200809L
#include <inttypes.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>

struct cells {
    size_t length;
    int64_t values[];
};

_Noreturn int64_t bench_fail(const char *message) {
    fprintf(stderr, "%s\n", message);
    exit(EXIT_FAILURE);
}

static size_t cell_bytes(int64_t length) {
    if (length < 0 || (uint64_t)length > (SIZE_MAX - sizeof(struct cells)) / sizeof(int64_t)) {
        bench_fail("Invalid Osprey benchmark buffer size");
    }
    return sizeof(struct cells) + (size_t)length * sizeof(int64_t);
}

struct cells *bench_cells(int64_t length) {
    struct cells *buffer = calloc(1, cell_bytes(length));
    if (!buffer) {
        bench_fail("Could not allocate Osprey benchmark buffer");
    }
    buffer->length = (size_t)length;
    return buffer;
}

struct cells *bench_grow(struct cells *buffer, int64_t length) {
    if (length < 0 || (size_t)length < buffer->length) {
        bench_fail("Cannot shrink Osprey benchmark buffer with bench_grow");
    }
    size_t previous = buffer->length;
    buffer = realloc(buffer, cell_bytes(length));
    if (!buffer) {
        bench_fail("Could not grow Osprey benchmark buffer");
    }
    buffer->length = (size_t)length;
    memset(buffer->values + previous, 0, (buffer->length - previous) * sizeof(int64_t));
    return buffer;
}

int64_t bench_get(const struct cells *buffer, int64_t index) {
    if (index < 0 || (uint64_t)index >= buffer->length) {
        bench_fail("Osprey benchmark buffer read out of bounds");
    }
    return buffer->values[index];
}

int64_t bench_set(struct cells *buffer, int64_t index, int64_t value) {
    if (index < 0 || (uint64_t)index >= buffer->length) {
        bench_fail("Osprey benchmark buffer write out of bounds");
    }
    buffer->values[index] = value;
    return 0;
}

int64_t bench_drop(struct cells *buffer) {
    free(buffer);
    return 0;
}

int64_t bench_now(void) {
    struct timespec time;
    if (clock_gettime(CLOCK_MONOTONIC, &time) != 0) {
        bench_fail("Could not read the monotonic clock");
    }
    return (int64_t)time.tv_sec * INT64_C(1000000000) + time.tv_nsec;
}

/* Osprey's signed words carry the 64-bit lanes. This exposes a wider product
 * so the hash schedules and 64-bit mixing can stay in Osprey. */
int64_t bench_mul_fold(uint64_t a, uint64_t b) {
    __uint128_t product = (__uint128_t)a * b;
    return (int64_t)((uint64_t)product ^ (uint64_t)(product >> 64));
}

const char *bench_u64(uint64_t value) {
    static char text[4][21];
    static unsigned next;
    char *slot = text[next];
    next = (next + 1) % 4;
    snprintf(slot, sizeof text[0], "%" PRIu64, value);
    return slot;
}

struct bytes {
    size_t length;
    unsigned char values[];
};

struct bytes *bench_bytes(int64_t length) {
    if (length < 0 || (uint64_t)length > SIZE_MAX - sizeof(struct bytes)) {
        bench_fail("Invalid Osprey benchmark byte buffer size");
    }
    struct bytes *buffer = calloc(1, sizeof(*buffer) + (size_t)length);
    if (!buffer) {
        bench_fail("Could not allocate Osprey benchmark byte buffer");
    }
    buffer->length = (size_t)length;
    return buffer;
}

int64_t bench_bytes_drop(struct bytes *buffer) {
    free(buffer);
    return 0;
}

int64_t bench_byte_set(struct bytes *buffer, int64_t index, int64_t value) {
    if (index < 0 || (uint64_t)index >= buffer->length || value < 0 || value > 255) {
        bench_fail("Invalid Osprey benchmark byte write");
    }
    buffer->values[index] = (unsigned char)value;
    return 0;
}

int64_t bench_load_le(const struct bytes *buffer, int64_t index, int64_t count) {
    if (index < 0 || count < 0 || count > 8 || (uint64_t)index > buffer->length ||
        (uint64_t)count > buffer->length - (size_t)index) {
        bench_fail("Invalid Osprey benchmark byte read");
    }
    uint64_t value = 0;
    for (int64_t i = 0; i < count; ++i) {
        value |= (uint64_t)buffer->values[index + i] << (8 * i);
    }
    return (int64_t)value;
}

static unsigned hex_digit(unsigned char digit) {
    if (digit >= '0' && digit <= '9') {
        return digit - '0';
    }
    if (digit >= 'a' && digit <= 'f') {
        return digit - 'a' + 10;
    }
    bench_fail("Invalid hexadecimal digit in Osprey benchmark fixture");
}

int64_t bench_parse_hex(const char *text) {
    if (strlen(text) != 16) {
        bench_fail("Expected 16-digit hexadecimal word in Osprey benchmark fixture");
    }
    uint64_t word = 0;
    for (; *text; ++text) {
        word = (word << 4) | hex_digit((unsigned char)*text);
    }
    return (int64_t)word;
}

struct bytes *bench_decode_hex(const char *text) {
    size_t length = strlen(text);
    if (length % 2 != 0 || length > INT64_MAX) {
        bench_fail("Invalid hexadecimal byte stream length in Osprey benchmark fixture");
    }
    struct bytes *buffer = bench_bytes((int64_t)(length / 2));
    for (size_t i = 0; i < buffer->length; ++i) {
        buffer->values[i] = (unsigned char)((hex_digit((unsigned char)text[2 * i]) << 4) |
                                             hex_digit((unsigned char)text[2 * i + 1]));
    }
    return buffer;
}

int64_t bench_byte_get(const struct bytes *buffer, int64_t index) {
    return bench_load_le(buffer, index, 1);
}
