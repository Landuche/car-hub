package dev.carhub.fipe;

import org.springframework.beans.factory.DisposableBean;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;

/** Quando a sincronização roda: no cron, ao subir a aplicação e logo depois de o admin gravar algo. */
@Component
public class FipeScheduler implements DisposableBean {

    private final FipeSyncService sync;
    private final FipeProperties props;

    /**
     * Uma thread e fila de 1 (não é bean, para não substituir o executor padrão do Boot).
     * Vários pedidos seguidos viram uma execução só: cada execução já pega tudo o que está pendente.
     */
    private final ThreadPoolExecutor executor = new ThreadPoolExecutor(1, 1, 0, TimeUnit.SECONDS,
            new ArrayBlockingQueue<>(1), r -> {
                Thread t = new Thread(r, "fipe-sync");
                t.setDaemon(true);
                return t;
            }, new ThreadPoolExecutor.DiscardPolicy());

    FipeScheduler(FipeSyncService sync, FipeProperties props) {
        this.sync = sync;
        this.props = props;
    }

    @Scheduled(cron = "${carhub.fipe.cron}")
    void onSchedule() {
        triggerSoon();
    }

    @EventListener(ApplicationReadyEvent.class)
    void onStartup() {
        triggerSoon();
    }

    /** Agenda uma passada em segundo plano (não bloqueia quem chamou). @return false se a integração está desligada */
    public boolean triggerSoon() {
        if (!props.enabled()) {
            return false;
        }
        executor.execute(sync::syncPending);
        return true;
    }

    @Override
    public void destroy() {
        executor.shutdownNow();
    }
}
