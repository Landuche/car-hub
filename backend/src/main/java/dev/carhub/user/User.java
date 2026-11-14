package dev.carhub.user;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.Instant;

@Entity
@Table(name = "app_user")
public class User {

    public enum Role { USER, ADMIN }

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 60)
    private String name;

    @Column(nullable = false, length = 70, unique = true)
    private String slug;

    @Column(nullable = false, length = 254)
    private String email;

    @Column(name = "password_hash", nullable = false, length = 100)
    private String passwordHash;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 10)
    private Role role = Role.USER;

    @Column(length = 280)
    private String bio;

    @Column(length = 255)
    private String photo;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    protected User() {
    }

    public User(String name, String slug, String email, String passwordHash) {
        this.name = name;
        this.slug = slug;
        this.email = email;
        this.passwordHash = passwordHash;
        this.createdAt = Instant.now();
        this.updatedAt = this.createdAt;
    }

    public void updateProfile(String name, String bio) {
        this.name = name;
        this.bio = bio;
        this.updatedAt = Instant.now();
    }

    /** @return a chave da foto anterior (para apagar depois do commit) */
    public String replacePhoto(String key) {
        String previous = this.photo;
        this.photo = key;
        this.updatedAt = Instant.now();
        return previous;
    }

    public void promote(Role role) {
        this.role = role;
        this.updatedAt = Instant.now();
    }

    public void changePassword(String hash) {
        this.passwordHash = hash;
        this.updatedAt = Instant.now();
    }

    public Long getId() { return id; }
    public String getName() { return name; }
    public String getSlug() { return slug; }
    public String getEmail() { return email; }
    public String getPasswordHash() { return passwordHash; }
    public Role getRole() { return role; }
    public String getBio() { return bio; }
    public String getPhoto() { return photo; }
    public Instant getCreatedAt() { return createdAt; }
}
