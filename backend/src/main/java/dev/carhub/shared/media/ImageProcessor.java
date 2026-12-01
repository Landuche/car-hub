package dev.carhub.shared.media;

import dev.carhub.shared.web.Problems;
import org.springframework.stereotype.Component;

import javax.imageio.IIOImage;
import javax.imageio.ImageIO;
import javax.imageio.ImageReader;
import javax.imageio.ImageWriteParam;
import javax.imageio.ImageWriter;
import javax.imageio.stream.ImageInputStream;
import javax.imageio.stream.ImageOutputStream;
import java.awt.Color;
import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.util.Iterator;

/**
 * Normaliza toda imagem que entra: aceita só JPEG/PNG de verdade (pelos bytes,
 * não pela extensão), limita o tamanho, reduz para no máximo {@link #MAX_WIDTH}
 * e re-encoda em JPEG. Re-encodar descarta metadados — inclusive o GPS do EXIF.
 */
@Component
public class ImageProcessor {

    public static final int MAX_WIDTH = 1600;
    static final int MIN_WIDTH = 400;
    static final long MAX_PIXELS = 50_000_000L; // trava contra "bomba" de descompressão
    static final float QUALITY = 0.86f;

    public record Processed(byte[] bytes, int width, int height) {
    }

    public Processed toJpeg(byte[] input) {
        if (!isJpeg(input) && !isPng(input)) {
            throw invalid("Envie uma foto em JPG ou PNG.");
        }
        BufferedImage source = read(input);
        if (source.getWidth() < MIN_WIDTH) {
            throw invalid("A foto precisa ter pelo menos " + MIN_WIDTH + " px de largura.");
        }
        BufferedImage scaled = scaleToRgb(source);
        return new Processed(writeJpeg(scaled), scaled.getWidth(), scaled.getHeight());
    }

    public static final int THUMB_WIDTH = 640;

    /** Foto e miniatura (para cards), lendo a imagem uma vez só. */
    public record WithThumb(Processed full, Processed thumb) {
    }

    public WithThumb toJpegWithThumb(byte[] input) {
        if (!isJpeg(input) && !isPng(input)) {
            throw invalid("Envie uma foto em JPG ou PNG.");
        }
        BufferedImage source = read(input);
        if (source.getWidth() < MIN_WIDTH) {
            throw invalid("A foto precisa ter pelo menos " + MIN_WIDTH + " px de largura.");
        }
        BufferedImage full = scaleToRgb(source);
        int tw = Math.min(full.getWidth(), THUMB_WIDTH);
        int th = Math.max(1, Math.round(full.getHeight() * (tw / (float) full.getWidth())));
        BufferedImage thumb = draw(full, tw, th);
        return new WithThumb(new Processed(writeJpeg(full), full.getWidth(), full.getHeight()),
                new Processed(writeJpeg(thumb), tw, th));
    }

    /** Só a miniatura, de uma foto que já passou por aqui (para gerar as que faltam). */
    public Processed toThumb(byte[] input) {
        BufferedImage src = read(input);
        int tw = Math.min(src.getWidth(), THUMB_WIDTH);
        int th = Math.max(1, Math.round(src.getHeight() * (tw / (float) src.getWidth())));
        return new Processed(writeJpeg(draw(src, tw, th)), tw, th);
    }

    /** Avatar: recorte quadrado no centro, {@link #AVATAR_SIZE} px, JPEG sem metadados. */
    public Processed toAvatar(byte[] input) {
        if (!isJpeg(input) && !isPng(input)) {
            throw invalid("Envie uma foto em JPG ou PNG.");
        }
        BufferedImage src = read(input);
        int side = Math.min(src.getWidth(), src.getHeight());
        if (side < MIN_AVATAR) {
            throw invalid("A foto precisa ter pelo menos " + MIN_AVATAR + " px no menor lado.");
        }
        BufferedImage square = src.getSubimage((src.getWidth() - side) / 2, (src.getHeight() - side) / 2, side, side);
        int size = Math.min(side, AVATAR_SIZE);
        BufferedImage out = draw(square, size, size);
        return new Processed(writeJpeg(out), size, size);
    }

    public static final int AVATAR_SIZE = 512;
    static final int MIN_AVATAR = 160;

    private static BufferedImage read(byte[] input) {
        try (ImageInputStream in = ImageIO.createImageInputStream(new ByteArrayInputStream(input))) {
            Iterator<ImageReader> readers = ImageIO.getImageReaders(in);
            if (!readers.hasNext()) {
                throw invalid("Não consegui ler essa imagem.");
            }
            ImageReader reader = readers.next();
            try {
                reader.setInput(in, true, true);
                // confere o tamanho pelo cabeçalho antes de decodificar tudo
                if ((long) reader.getWidth(0) * reader.getHeight(0) > MAX_PIXELS) {
                    throw invalid("Imagem grande demais (máx. " + MAX_PIXELS / 1_000_000 + " megapixels).");
                }
                return reader.read(0);
            } finally {
                reader.dispose();
            }
        } catch (IOException | RuntimeException e) {
            if (e instanceof org.springframework.web.ErrorResponseException ere) {
                throw ere;
            }
            throw invalid("Não consegui ler essa imagem.");
        }
    }

    /** Reduz mantendo a proporção e achata transparência sobre branco (JPEG não tem alfa). */
    private static BufferedImage scaleToRgb(BufferedImage src) {
        int w = Math.min(src.getWidth(), MAX_WIDTH);
        int h = Math.max(1, Math.round(src.getHeight() * (w / (float) src.getWidth())));
        return draw(src, w, h);
    }

    /**
     * Desenha em RGB do tamanho pedido, achatando transparência sobre branco.
     * Reduções grandes vão pela metade em passos: o bicúbico do Java2D olha só
     * 4×4 pixels vizinhos, e reduzir 4000 → 640 de uma vez sai serrilhado.
     */
    private static BufferedImage draw(BufferedImage src, int w, int h) {
        while (src.getWidth() >= w * 2 && src.getHeight() >= h * 2) {
            src = drawOnce(src, src.getWidth() / 2, src.getHeight() / 2);
        }
        return drawOnce(src, w, h);
    }

    private static BufferedImage drawOnce(BufferedImage src, int w, int h) {
        BufferedImage out = new BufferedImage(w, h, BufferedImage.TYPE_INT_RGB);
        Graphics2D g = out.createGraphics();
        try {
            g.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BICUBIC);
            g.setRenderingHint(RenderingHints.KEY_RENDERING, RenderingHints.VALUE_RENDER_QUALITY);
            g.setRenderingHint(RenderingHints.KEY_ANTIALIASING, RenderingHints.VALUE_ANTIALIAS_ON);
            g.setColor(Color.WHITE);
            g.fillRect(0, 0, w, h);
            g.drawImage(src, 0, 0, w, h, null);
        } finally {
            g.dispose();
        }
        return out;
    }

    private static byte[] writeJpeg(BufferedImage img) {
        ImageWriter writer = ImageIO.getImageWritersByFormatName("jpeg").next();
        ByteArrayOutputStream bytes = new ByteArrayOutputStream();
        try (ImageOutputStream out = ImageIO.createImageOutputStream(bytes)) {
            writer.setOutput(out);
            ImageWriteParam param = writer.getDefaultWriteParam();
            param.setCompressionMode(ImageWriteParam.MODE_EXPLICIT);
            param.setCompressionQuality(QUALITY);
            writer.write(null, new IIOImage(img, null, null), param);
        } catch (IOException e) {
            throw new IllegalStateException("Falha ao gerar o JPEG", e);
        } finally {
            writer.dispose();
        }
        return bytes.toByteArray();
    }

    static boolean isJpeg(byte[] b) {
        return b.length > 3 && (b[0] & 0xFF) == 0xFF && (b[1] & 0xFF) == 0xD8 && (b[2] & 0xFF) == 0xFF;
    }

    static boolean isPng(byte[] b) {
        return b.length > 8 && (b[0] & 0xFF) == 0x89 && b[1] == 'P' && b[2] == 'N' && b[3] == 'G';
    }

    private static org.springframework.web.ErrorResponseException invalid(String detail) {
        return Problems.badRequest("Imagem inválida", detail);
    }
}
