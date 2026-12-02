# ---- build ----
FROM eclipse-temurin:25-jdk AS build
WORKDIR /src
COPY gradlew settings.gradle.kts build.gradle.kts ./
COPY gradle gradle
RUN chmod +x gradlew && ./gradlew --no-daemon dependencies -q > /dev/null
COPY src src
RUN ./gradlew --no-daemon bootJar -x test

# ---- runtime ----
FROM eclipse-temurin:25-jre
WORKDIR /app
RUN useradd --system --uid 1001 carhub && mkdir -p /data/media /data/keys \
    && chown carhub /data/media /data/keys && chmod 700 /data/keys
COPY --from=build /src/build/libs/*.jar app.jar
USER carhub
EXPOSE 8080
ENTRYPOINT ["java", "-XX:MaxRAMPercentage=75", "-jar", "/app/app.jar"]
