package com.lossyntro.preflightspring.entity;

import com.lossyntro.preflightspring.enums.MarketingStatus;
import jakarta.persistence.*;
import lombok.Data;
import org.hibernate.annotations.CreationTimestamp;

import java.time.Instant;

@Entity
@Table(name = "marketing_contacts")
@Data
public class MarketingContact {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private String name;

    @Column(nullable = false)
    private String email;

    @Enumerated(EnumType.STRING)
    @Column
    private MarketingStatus status = MarketingStatus.SUBSCRIBED;

    @CreationTimestamp
    @Column(name = "consented_at", updatable = false)
    private Instant consented_at = Instant.now();

    @Column
    private Instant unsubscribed_at;
}
