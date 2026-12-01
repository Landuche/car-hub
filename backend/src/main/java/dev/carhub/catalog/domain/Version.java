package dev.carhub.catalog.domain;

import dev.carhub.catalog.domain.Enums.Fuel;
import dev.carhub.catalog.domain.Enums.Origin;
import dev.carhub.catalog.domain.Enums.VersionStatus;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;

import java.time.Instant;

/**
 * Versão = a unidade que se compara (modelo + ano-modelo + nome da versão).
 * A ficha técnica fica em {@link TechnicalSheet}, com a mesma chave primária.
 */
@Entity
@Table(name = "car_version")
public class Version {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "model_id")
    private CarModel model;

    @Column(name = "model_year", nullable = false)
    private short modelYear;

    @Column(nullable = false, length = 120)
    private String name;

    @Column(nullable = false, length = 160)
    private String slug;

    @Column(length = 40)
    private String generation;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private Fuel fuel;

    @Enumerated(EnumType.STRING)
    @Column(length = 20)
    private Origin origin;

    @Column(name = "fipe_code", length = 8)
    private String fipeCode;

    @Column(name = "main_photo")
    private String mainPhoto;

    /** Miniatura da capa (mantida por SQL junto com main_photo, em VersionPhotos). */
    @Column(name = "main_thumb")
    private String mainThumb;

    /**
     * Contadores de visita (ViewStore escreve por SQL). Só leitura aqui: salvar a
     * versão no admin nunca pode zerar ou voltar um contador. Servem para ordenar.
     */
    @Column(name = "total_views", insertable = false, updatable = false)
    private long totalViews;

    @Column(name = "month_views", insertable = false, updatable = false)
    private int monthViews;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private VersionStatus status = VersionStatus.ACTIVE;

    @Column(name = "created_at", nullable = false, insertable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false, insertable = false)
    private Instant updatedAt;

    protected Version() {
    }

    public Version(CarModel model, short modelYear, String name, String slug, Fuel fuel) {
        this.updatedAt = Instant.now();
        this.model = model;
        this.modelYear = modelYear;
        this.name = name;
        this.slug = slug;
        this.fuel = fuel;
    }

    /** Dados de identificação editáveis pelo admin (a ficha fica em TechnicalSheet). */
    public void update(short modelYear, String name, String slug, String generation,
                       Fuel fuel, Origin origin, String fipeCode) {
        this.modelYear = modelYear;
        this.name = name;
        this.slug = slug;
        this.generation = generation;
        this.fuel = fuel;
        this.origin = origin;
        this.fipeCode = fipeCode;
        this.updatedAt = Instant.now();
    }

    /** Troca a foto principal; devolve a chave anterior (para apagar o arquivo). */
    public String replaceMainPhoto(String key) {
        String previous = this.mainPhoto;
        this.mainPhoto = key;
        this.updatedAt = Instant.now();
        return previous;
    }

    public Long getId() {
        return id;
    }

    public CarModel getModel() {
        return model;
    }

    public short getModelYear() {
        return modelYear;
    }

    public String getName() {
        return name;
    }

    public String getSlug() {
        return slug;
    }

    public String getGeneration() {
        return generation;
    }

    public Fuel getFuel() {
        return fuel;
    }

    public Origin getOrigin() {
        return origin;
    }

    public String getFipeCode() {
        return fipeCode;
    }

    public String getMainPhoto() {
        return mainPhoto;
    }

    public String getMainThumb() {
        return mainThumb;
    }

    public VersionStatus getStatus() {
        return status;
    }

    /** Nome completo para exibição: "BMW Série 3 323i 2.5". */
    public String displayName() {
        return model.getBrand().getName() + " " + model.getName() + " " + name;
    }
}
