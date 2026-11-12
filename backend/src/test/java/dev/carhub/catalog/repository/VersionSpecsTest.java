package dev.carhub.catalog.repository;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class VersionSpecsTest {

    @Test
    void splitsQueryIntoLowercaseTerms() {
        assertThat(VersionSpecs.terms("  BMW   323i 1999 ")).containsExactly("bmw", "323i", "1999");
    }

    @Test
    void blankQueryHasNoTerms() {
        assertThat(VersionSpecs.terms(null)).isEmpty();
        assertThat(VersionSpecs.terms("   ")).isEmpty();
    }

    @Test
    void stripsLikeWildcardsSoUserInputIsLiteral() {
        assertThat(VersionSpecs.terms("100% _ civic")).containsExactly("100", "civic");
    }
}
