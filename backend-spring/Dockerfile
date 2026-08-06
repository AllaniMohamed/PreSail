# --- Build stage -----------------------------------------------------------
FROM eclipse-temurin:21-jdk-alpine AS build
WORKDIR /app

# Copy wrapper + pom first so dependency layer caches independently of source changes
COPY mvnw .
COPY .mvn .mvn
COPY pom.xml .
RUN chmod +x mvnw && ./mvnw dependency:go-offline -B

COPY src src
RUN ./mvnw clean package -DskipTests -B

# --- Runtime stage -----------------------------------------------------------
FROM eclipse-temurin:21-jre-alpine

# Run as non-root — this container talks to Postgres and holds the internal
# shared-secret for the Flask boundary, so it shouldn't run as root
RUN addgroup -S spring && adduser -S spring -G spring

WORKDIR /app
COPY --from=build /app/target/*.jar app.jar
RUN chown spring:spring app.jar
USER spring

EXPOSE 8081

# JAVA_OPTS is already set at the compose level (-Xms512m -Xmx1536m) — this
# picks it up via env, no need to hardcode heap flags here
ENTRYPOINT ["sh", "-c", "java $JAVA_OPTS -jar app.jar"]