package dev.carhub.shared.web;

import java.text.Normalizer;
import java.util.Locale;

/** "Série 3" → "serie-3", "323i 2.5" → "323i-2-5". */
public final class Slugs {

    private Slugs() {
    }

    public static String of(String text) {
        String ascii = Normalizer.normalize(text, Normalizer.Form.NFD).replaceAll("\\p{M}", "");
        return ascii.toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9]+", "-").replaceAll("(^-|-$)", "");
    }
}
