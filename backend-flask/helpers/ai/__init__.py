"""helpers.ai — package version of the old monolithic ai.py."""

from .config import (OPENROUTER_API_KEY, OPENROUTER_MODELS, OPENROUTER_RPM_BUDGET,
                     SUCCESS_COOLDOWN_SECONDS, FAILURE_COOLDOWN_SECONDS,
                     MAX_FILE_SIZE, SOURCE_SAMPLE_MAX_CHARS, MAX_TOTAL_CONTEXT,
                     SCAN_JOB_TIMEOUT_SECONDS, SCAN_RESULT_TTL_SECONDS)
from .limits import throttle_openrouter, is_in_cooldown, set_cooldown
from .trees import (LANGUAGE_EXTENSIONS, IGNORED_DIR_SEGMENTS, SOURCE_CODE_EXTENSIONS,
                    EXISTENCE_ONLY_FILES, is_vendored_path, detect_vendored_dirs,
                    strip_vendored, gitignore_issue, gitignore_fix,
                    detect_language_from_tree, count_analyzable_files)
from .github import parse_github_url, gh_headers, fetch_tree, fetch_file_content
from .services import (SERVICE_MANIFESTS, detect_service_dirs, detect_architecture,
                       identify_scanned_service, detect_stack_by_service,
                       classify_service_role, classify_all_service_roles,
                       scope_tree_to_service, list_scannable_services)
from .file_selection import (PRIORITY_FILES, is_priority, select_files,
                             build_context, context_file_paths)
from .scanning import (scan_committed_env_files, scan_credential_files,
                       scan_hardcoded_secrets_in_context,
                       scan_auth_config_files, scan_auth_evidence_files,
                       is_auth_evidence_candidate,
                       AUTH_EVIDENCE_MAX_FILES, AUTH_EVIDENCE_MAX_CHARS)
from .report_schema import (REQUIRED_KEYS, SCORE_CATEGORIES,
                            validate_report, compute_missing_configs)
from .json_extraction import extract_json_object
from .llm import call_llm, extract_framework_version

__all__ = [name for name in dir() if not name.startswith("_")]