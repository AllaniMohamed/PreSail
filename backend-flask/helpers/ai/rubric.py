# ── Rubric definitions ────────────────────────────────────────────────────
# Universal checks apply to every repo regardless of stack
UNIVERSAL_CHECKS = [
    # (check_id,                            points, category)
    ("has_dockerfile", 10, "Containerization"),
    ("dockerfile_uses_nonroot_user", 5, "Containerization"),
    ("dockerfile_uses_slim_base_image", 3, "Containerization"),
    ("dockerfile_uses_prod_server", 7, "Containerization"),
    ("has_dockerignore", 3, "Containerization"),
    ("has_docker_compose", 3, "Containerization"),
    ("no_env_file_committed_to_repo", 8, "Security"),
    ("no_committed_credential_files", 8, "Security"),
    ("no_hardcoded_secrets", 9, "Security"),
    ("has_env_example_file", 4, "Security"),
    ("no_debug_mode_in_prod", 5, "Security"),
    ("cors_not_wildcard_in_prod", 4, "Security"),
    ("no_devtools_in_prod_deps", 3, "Security"),
    ("api_routes_require_authentication", 9, "Security"),
    ("has_ci_cd_pipeline", 9, "CI/CD"),
    ("has_health_check_endpoint", 5, "CI/CD"),
    ("tests_not_skipped_in_build", 3, "CI/CD"),
    ("has_test_files", 3, "CI/CD"),
    ("no_dev_database_in_prod", 8, "Configuration"),
    ("db_connection_from_env_var", 4, "Configuration"),
    ("has_prod_config_profile", 3, "Configuration"),
    ("has_dependency_manifest", 2, "Configuration"),
    ("has_readme", 2, "Code Quality"),
    ("has_input_validation", 4, "Code Quality"),
    ("has_structured_error_handling", 2, "Code Quality"),
    ("no_commented_out_debug_code", 2, "Code Quality"),
    ("no_unpaginated_collection_endpoints", 4, "Code Quality"),
    ("no_hardcoded_urls_or_origins_in_code", 3, "Code Quality"),
    ("has_logging_configuration", 3, "Code Quality"),
]

# Stack-specific extra checks keyed by detected language
STACK_CHECKS = {
    "python": [
        ("python_uses_prod_server_with_workers", 7, "Containerization"),
        ("python_has_requirements_txt", 3, "Configuration"),
        ("python_no_debug_true_in_app_run", 4, "Security"),
        ("python_secret_key_from_env", 4, "Security"),
        ("python_no_sqlite_in_prod_db_url", 5, "Configuration"),
        ("python_no_hardcoded_cors_origins", 3, "Configuration"),
        ("python_uses_pagination_not_all_records", 4, "Code Quality"),
    ],
    "node": [
        ("node_uses_pm2_not_node_directly", 5, "Containerization"),
        ("node_has_package_lock_or_yarn_lock", 3, "Configuration"),
        ("node_no_nodemon_in_prod_start_script", 4, "Containerization"),
        ("node_secrets_from_env_not_hardcoded", 4, "Security"),
        ("node_has_engines_field_in_package_json", 2, "Configuration"),
        ("node_no_hardcoded_cors_origins", 3, "Configuration"),
        ("node_uses_pagination_not_all_records", 4, "Code Quality"),
    ],
    "java": [
        ("java_no_h2_runtime_scope_in_pom", 7, "Configuration"),
        ("java_uses_prod_spring_profile", 5, "Configuration"),
        ("java_has_spring_boot_actuator", 5, "CI/CD"),
        ("java_has_spring_security", 6, "Security"),
        ("java_no_maven_test_skip_in_dockerfile", 4, "CI/CD"),
        ("java_jvm_memory_flags_set", 3, "Containerization"),
        ("java_uses_pageable_not_findall", 4, "Code Quality"),
        ("java_no_cors_wildcard_in_config", 3, "Configuration"),
    ],
    "go": [
        ("go_uses_scratch_or_distroless_base", 5, "Containerization"),
        ("go_has_go_sum_file", 3, "Configuration"),
        ("go_binary_is_statically_compiled", 3, "Containerization"),
        ("go_no_hardcoded_connection_strings", 3, "Configuration"),
        ("go_uses_pagination_not_full_table_scan", 4, "Code Quality"),
    ],
    "ruby": [
        ("ruby_uses_puma_or_unicorn", 5, "Containerization"),
        ("ruby_has_gemfile_lock", 3, "Configuration"),
        ("ruby_secrets_from_rails_credentials", 4, "Security"),
        ("ruby_no_sqlite_in_prod_database_yml", 4, "Configuration"),
        ("ruby_uses_pagination_not_all_records", 4, "Code Quality"),
    ],
    "php": [
        ("php_uses_php_fpm_not_builtin_server", 5, "Containerization"),
        ("php_has_composer_lock", 3, "Configuration"),
        ("php_no_display_errors_in_prod", 4, "Security"),
        ("php_no_sqlite_in_prod_db", 5, "Configuration"),
        ("php_cors_origins_from_env_not_hardcoded", 4, "Configuration"),
        ("php_app_debug_false_in_prod", 4, "Security"),
        ("php_app_key_set_in_env", 3, "Security"),
    ],
}

CATEGORIES = ["Containerization", "Security", "CI/CD", "Configuration", "Code Quality"]

# Some checks represent a single catastrophic failure, not "one point among
# many" -- averaging lets a CRITICAL hole get diluted by several unrelated
# passing checks (e.g. no auth on any route + perfect secret hygiene still
# averaged out to 17/20 Security). These checks CAP their category outright
# when failed, regardless of how many other checks in that category pass.
CATEGORY_SCORE_CAPS = {
    "api_routes_require_authentication": ("Security", 6),
    "no_committed_credential_files": ("Security", 4),
    "no_env_file_committed_to_repo": ("Security", 8),
}