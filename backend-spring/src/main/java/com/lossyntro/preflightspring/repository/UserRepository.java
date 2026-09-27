package com.lossyntro.preflightspring.repository;

import com.lossyntro.preflightspring.entity.User;
import org.springframework.data.jpa.repository.*;
import org.springframework.data.repository.query.Param;

import java.util.Optional;

public interface UserRepository extends JpaRepository<User, Long> {
    Optional<User> findByGithubId(Long githubId);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("UPDATE User u SET u.credits = u.credits - 1 WHERE u.id = :id AND u.credits > 0")
    int decrementIfPositive(@Param("id") Long id);

    @Query("SELECT u.githubId FROM User u WHERE u.id = :id")
    Long findGithubIdByNormalId(@Param("id") Long id);

    @Modifying
    @Query("UPDATE User u SET u.credits = :credits WHERE u.githubId = :githubId")
    void resetCredits(@Param("githubId") Long githubId, @Param("credits") Integer credits);
}
