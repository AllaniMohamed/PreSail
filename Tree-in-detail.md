# Preflight Project Tree

This tree lists every tracked or otherwise non-ignored file in the project. Files and directories excluded by the repository's `.gitignore` rules are intentionally omitted.

```text
.
├── .dockerignore
├── .env.flask.example
├── .env.postgres.example
├── .env.spring.example
├── .gitignore
├── README.md
├── Tree-in-detail.md
├── docker-compose.yml
├── backend-flask/
│   ├── .dockerignore
│   ├── Dockerfile
│   ├── app.py
│   ├── requirements.txt
│   ├── tasks.py
│   └── helpers/
│       ├── credits.py
│       └── ai/
│           ├── __init__.py
│           ├── config.py
│           ├── file_selection.py
│           ├── github.py
│           ├── json_extraction.py
│           ├── limits.py
│           ├── llm.py
│           ├── report_schema.py
│           ├── rubric.py
│           ├── scanning.py
│           ├── services.py
│           └── trees.py
├── backend-spring/
│   ├── .dockerignore
│   ├── .gitattributes
│   ├── .gitignore
│   ├── Dockerfile
│   ├── mvnw
│   ├── mvnw.cmd
│   ├── pom.xml
│   ├── .mvn/
│   │   └── wrapper/
│   │       └── maven-wrapper.properties
│   └── src/
│       ├── main/
│       │   ├── java/
│       │   │   └── com/
│       │   │       └── lossyntro/
│       │   │           └── preflightspring/
│       │   │               ├── BackendSpringApplication.java
│       │   │               ├── config/
│       │   │               │   ├── BlockDirectNavigationFilter.java
│       │   │               │   ├── GithubOAuthSuccessHandler.java
│       │   │               │   ├── InternalApiKeyFilter.java
│       │   │               │   ├── RestAuthenticationEntryPoint.java
│       │   │               │   └── SecurityConfig.java
│       │   │               ├── controller/
│       │   │               │   ├── AnalyzeController.java
│       │   │               │   ├── AuthController.java
│       │   │               │   ├── FeedbackController.java
│       │   │               │   ├── InternalCreditsController.java
│       │   │               │   └── ScanController.java
│       │   │               ├── dto/
│       │   │               │   ├── CurrentLoginResponse.java
│       │   │               │   └── FeedbackRequest.java
│       │   │               ├── entity/
│       │   │               │   ├── CreditTransaction.java
│       │   │               │   ├── FeedbackSubmission.java
│       │   │               │   ├── SignupHistory.java
│       │   │               │   └── User.java
│       │   │               ├── exception/
│       │   │               │   └── InsufficientCreditsException.java
│       │   │               ├── repository/
│       │   │               │   ├── CreditTransactionRepository.java
│       │   │               │   ├── FeedbackSubmissionRepository.java
│       │   │               │   ├── SignupHistoryRepository.java
│       │   │               │   └── UserRepository.java
│       │   │               ├── service/
│       │   │               │   ├── CreditService.java
│       │   │               │   ├── GithubApiService.java
│       │   │               │   ├── TokenEncryptionService.java
│       │   │               │   └── UserService.java
│       │   │               └── utils/
│       │   │                   └── InternalRestTemplate.java
│       │   └── resources/
│       │       ├── application.properties
│       │       ├── static/
│       │       └── templates/
│       └── test/
│           └── java/
│               └── com/
│                   └── lossyntro/
│                       └── preflightspring/
│                           └── BackendSpringApplicationTests.java
└── frontend/
    ├── .dockerignore
    ├── .gitignore
    ├── Dockerfile
    ├── README.md
    ├── eslint.config.js
    ├── index.html
    ├── nginx.conf
    ├── package-lock.json
    ├── package.json
    ├── vite.config.js
    ├── public/
    │   ├── favicon.svg
    │   ├── favicon-white.svg
    │   ├── jetbrains-mono.regular.ttf
    │   └── samples/
    │       ├── demo-poster.png
    │       ├── demo-report.pdf
    │       └── demo.mp4
    └── src/
        ├── App.jsx
        ├── index.css
        ├── main.jsx
        ├── marketing.css
        ├── preflight-chrome.css
        ├── utils.js
        ├── assets/
        │   └── fonts/
        │       ├── inter.28pt-bold.ttf
        │       ├── inter.28pt-semibold.ttf
        │       └── inter.regular.ttf
        ├── components/
        │   ├── LoadingIndicator.jsx
        │   ├── Reveal.jsx
        │   ├── ThemeIcon.jsx
        │   ├── UserProfilePopover.jsx
        │   ├── UserProfileTicket.jsx
        │   ├── landing/
        │   │   ├── HeroForm.jsx
        │   │   ├── LoginComponent.jsx
        │   │   ├── MarketingNav.jsx
        │   │   ├── SiteFooter.jsx
        │   │   └── TelemetryCanvas.jsx
        │   └── preflight/
        │       ├── Drawer.jsx
        │       ├── PreflightFooter.jsx
        │       ├── PreflightHeader.jsx
        │       ├── UtilityRail.jsx
        │       └── drawers/
        │           ├── ChangelogDrawer.jsx
        │           ├── DocsDrawer.jsx
        │           ├── FeedbackDrawer.jsx
        │           └── ProfileDrawer.jsx
        ├── layouts/
        │   ├── LandingLayout.jsx
        │   └── PreflightLayout.jsx
        ├── logo_no_text.svg
        ├── logo_no_text_white.svg
        ├── logo_with_text.png
        ├── pages/
        │   ├── DocsPage.jsx
        │   ├── LandingPage.jsx
        │   ├── LegalPage.jsx
        │   ├── PricingPage.jsx
        │   └── preflight/
        │       └── AnalyzePage.jsx
        └── pdf/
            ├── PreflightReport.jsx
            └── branding.js
```
