package com.lossyntro.preflightspring.repository;

import com.lossyntro.preflightspring.entity.Review;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.util.List;
import java.util.Optional;

public interface ReviewRepository extends JpaRepository<Review, Long> {
    boolean existsByGithubId(Long githubId);
    List<Review> findAllByGithubId(Long githubId);

    @Query(value = "select * from reviews where github_id = :githubId order by created_at desc limit 1", nativeQuery = true)
    Optional<Review> findLatestByGithubId(Long githubId);
}
