#include <stdio.h>
int main(int argc, char **argv) {
    FILE *f = argc > 1 ? fopen(argv[1], "r") : 0;
    if (!f) return 1;
    int c;
    while ((c = fgetc(f)) != EOF) putchar(c);
    return 0;
}
