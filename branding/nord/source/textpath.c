/*
 * Convert a Pango text layout into an SVG path string.
 *
 * Used only by branding/nord/generate.py to turn the "Nord" wordmark text into
 * outlines, so the delivered SVG does not depend on an installed font.
 *
 * Build: gcc -O2 textpath.c -o textpath $(pkg-config --cflags --libs pangocairo)
 * Usage: textpath <text> <family> <pango-weight> <size-px> [variations]
 *
 * stdout: SVG path data.
 * stderr: BASELINE <px> and INK <x> <y> <width> <height> LOGICAL <x> <width>.
 */
#include <pango/pangocairo.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

int main(int argc, char **argv) {
  if (argc < 5) {
    fprintf(stderr, "usage: %s text family weight size_px [variations]\n", argv[0]);
    return 2;
  }
  const char *text = argv[1];
  const char *family = argv[2];
  PangoWeight weight = (PangoWeight)atoi(argv[3]);
  double size_px = atof(argv[4]);
  const char *variations = argc > 5 ? argv[5] : NULL;

  cairo_surface_t *surface =
      cairo_image_surface_create(CAIRO_FORMAT_ARGB32, 8, 8);
  cairo_t *cr = cairo_create(surface);
  PangoLayout *layout = pango_cairo_create_layout(cr);
  PangoFontDescription *desc = pango_font_description_new();
  pango_font_description_set_family(desc, family);
  pango_font_description_set_weight(desc, weight);
  pango_font_description_set_absolute_size(desc, size_px * PANGO_SCALE);
  if (variations) pango_font_description_set_variations(desc, variations);
  pango_layout_set_font_description(layout, desc);
  pango_layout_set_text(layout, text, -1);

  PangoRectangle ink, logical;
  pango_layout_get_extents(layout, &ink, &logical);
  fprintf(stderr, "BASELINE %.3f\n",
          (double)pango_layout_get_baseline(layout) / PANGO_SCALE);
  fprintf(stderr, "INK %.3f %.3f %.3f %.3f LOGICAL %.3f %.3f\n",
          (double)ink.x / PANGO_SCALE, (double)ink.y / PANGO_SCALE,
          (double)ink.width / PANGO_SCALE, (double)ink.height / PANGO_SCALE,
          (double)logical.x / PANGO_SCALE, (double)logical.width / PANGO_SCALE);

  pango_cairo_layout_path(cr, layout);
  cairo_path_t *path = cairo_copy_path(cr);
  for (int i = 0; i < path->num_data; i += path->data[i].header.length) {
    cairo_path_data_t *d = &path->data[i];
    switch (d->header.type) {
      case CAIRO_PATH_MOVE_TO:
        printf("M%.2f %.2f", d[1].point.x, d[1].point.y);
        break;
      case CAIRO_PATH_LINE_TO:
        printf("L%.2f %.2f", d[1].point.x, d[1].point.y);
        break;
      case CAIRO_PATH_CURVE_TO:
        printf("C%.2f %.2f %.2f %.2f %.2f %.2f", d[1].point.x, d[1].point.y,
               d[2].point.x, d[2].point.y, d[3].point.x, d[3].point.y);
        break;
      case CAIRO_PATH_CLOSE_PATH:
        printf("Z");
        break;
    }
  }
  printf("\n");

  cairo_path_destroy(path);
  g_object_unref(layout);
  cairo_destroy(cr);
  cairo_surface_destroy(surface);
  return 0;
}
