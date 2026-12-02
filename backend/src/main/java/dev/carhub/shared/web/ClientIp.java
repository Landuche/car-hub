package dev.carhub.shared.web;

import jakarta.servlet.http.HttpServletRequest;

import java.net.InetAddress;
import java.net.UnknownHostException;

/**
 * IP de quem fez o pedido. O nginx do front repassa o IP real em X-Real-IP, mas esse
 * cabeçalho só vale quando a conexão vem de uma rede interna (o próprio proxy): vindo
 * de fora, qualquer um poderia inventar um IP por pedido e escapar dos limites.
 */
public final class ClientIp {

    private ClientIp() {
    }

    public static String of(HttpServletRequest req) {
        String remote = req.getRemoteAddr();
        String real = req.getHeader("X-Real-IP");
        if (real != null && !real.isBlank() && real.length() <= 45 && internal(remote)) {
            return real.trim();
        }
        return remote;
    }

    /** Loopback ou faixa privada (10/8, 172.16/12, 192.168/16, fc00::/7...): a rede do Docker e a máquina. */
    static boolean internal(String address) {
        if (address == null || address.isBlank() || !address.matches("[0-9a-fA-F:.%]+")) {
            return false;
        }
        try {
            InetAddress a = InetAddress.getByName(address); // só literais: não faz consulta DNS
            if (a.isLoopbackAddress() || a.isSiteLocalAddress() || a.isLinkLocalAddress()) {
                return true;
            }
            byte[] b = a.getAddress();
            return b.length == 16 && (b[0] & 0xfe) == 0xfc;
        } catch (UnknownHostException e) {
            return false;
        }
    }
}
