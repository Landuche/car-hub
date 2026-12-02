package dev.carhub.shared.web;

import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;

import static org.assertj.core.api.Assertions.assertThat;

/** X-Real-IP só vale vindo do proxy (rede interna); de fora, vale o endereço da conexão. */
class ClientIpTest {

    private static MockHttpServletRequest from(String remote, String realIp) {
        var r = new MockHttpServletRequest();
        r.setRemoteAddr(remote);
        if (realIp != null) r.addHeader("X-Real-IP", realIp);
        return r;
    }

    @Test
    void trustsTheHeaderOnlyFromInternalAddresses() {
        assertThat(ClientIp.of(from("172.18.0.5", "203.0.113.9"))).isEqualTo("203.0.113.9"); // nginx no Docker
        assertThat(ClientIp.of(from("127.0.0.1", "203.0.113.9"))).isEqualTo("203.0.113.9");
        assertThat(ClientIp.of(from("198.51.100.7", "1.2.3.4"))).isEqualTo("198.51.100.7"); // cliente de fora inventando
        assertThat(ClientIp.of(from("198.51.100.7", null))).isEqualTo("198.51.100.7");
    }

    @Test
    void recognizesPrivateRanges() {
        assertThat(ClientIp.internal("10.0.0.1")).isTrue();
        assertThat(ClientIp.internal("192.168.1.10")).isTrue();
        assertThat(ClientIp.internal("::1")).isTrue();
        assertThat(ClientIp.internal("fd12::1")).isTrue();
        assertThat(ClientIp.internal("8.8.8.8")).isFalse();
        assertThat(ClientIp.internal("exemplo.com")).isFalse();
    }
}
