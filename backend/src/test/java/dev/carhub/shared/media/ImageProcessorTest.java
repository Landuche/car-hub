package dev.carhub.shared.media;

import org.junit.jupiter.api.Test;
import org.springframework.web.ErrorResponseException;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class ImageProcessorTest {

    private final ImageProcessor processor = new ImageProcessor();

    static byte[] image(int w, int h, String format, int type) throws IOException {
        BufferedImage img = new BufferedImage(w, h, type);
        var out = new ByteArrayOutputStream();
        ImageIO.write(img, format, out);
        return out.toByteArray();
    }

    @Test
    void bigPngBecomesJpegCappedAt1600Wide() throws IOException {
        var result = processor.toJpeg(image(3200, 2000, "png", BufferedImage.TYPE_INT_ARGB));

        assertThat(ImageProcessor.isJpeg(result.bytes())).isTrue();
        assertThat(result.width()).isEqualTo(1600);
        assertThat(result.height()).isEqualTo(1000);
        BufferedImage back = ImageIO.read(new ByteArrayInputStream(result.bytes()));
        assertThat(back.getWidth()).isEqualTo(1600);
    }

    @Test
    void smallerImagesAreNotUpscaled() throws IOException {
        var result = processor.toJpeg(image(800, 500, "jpg", BufferedImage.TYPE_INT_RGB));
        assertThat(result.width()).isEqualTo(800);
    }

    @Test
    void reencodingDropsMetadata() throws IOException {
        // JPEG com um segmento APP1 "Exif" falso logo após o SOI
        byte[] plain = image(800, 500, "jpg", BufferedImage.TYPE_INT_RGB);
        byte[] marker = "Exif\0\0GPS-LATITUDE-SECRETA".getBytes(StandardCharsets.ISO_8859_1);
        var withExif = new ByteArrayOutputStream();
        withExif.write(plain, 0, 2);
        withExif.write(new byte[]{(byte) 0xFF, (byte) 0xE1, 0, (byte) (marker.length + 2)});
        withExif.write(marker);
        withExif.write(plain, 2, plain.length - 2);

        byte[] out = processor.toJpeg(withExif.toByteArray()).bytes();
        assertThat(new String(out, StandardCharsets.ISO_8859_1)).doesNotContain("GPS-LATITUDE-SECRETA");
    }

    @Test
    void rejectsWhatIsNotJpegOrPng() throws IOException {
        assertThatThrownBy(() -> processor.toJpeg("<svg onload=alert(1)>".getBytes()))
                .isInstanceOf(ErrorResponseException.class);
        assertThatThrownBy(() -> processor.toJpeg(image(800, 500, "gif", BufferedImage.TYPE_INT_RGB)))
                .isInstanceOf(ErrorResponseException.class);
    }

    @Test
    void rejectsTinyAndCorruptImages() throws IOException {
        assertThatThrownBy(() -> processor.toJpeg(image(200, 120, "png", BufferedImage.TYPE_INT_RGB)))
                .isInstanceOfSatisfying(ErrorResponseException.class,
                        e -> assertThat(e.getBody().getDetail()).contains("400 px"));
        byte[] truncated = new byte[]{(byte) 0x89, 'P', 'N', 'G', 13, 10, 26, 10, 0, 0};
        assertThatThrownBy(() -> processor.toJpeg(truncated)).isInstanceOf(ErrorResponseException.class);
    }
}
