const SAMPLE_REPORTS = [
    {
        id: 1,
        headline: "No staged data. This is one real run, paste to report, recorded start to finish and the exact PDF it produced.",
        type: 'monolithic',
        repo: 'Dummy-Backends/symfony-backend',
        description: 'Symfony 3.3 HRIS API with JWT auth, Docker deploy, but has committed credentials, hardcoded secrets, and no CI/CD pipeline.',
        score: 51,
        scoreColor: 'var(--signal-warning)',  // var(--signal-success) | var(--signal-warning) | var(--signal-danger)
        scanTime: '2m 22s',
        pdfUrl: 'https://media.preflight.dpdns.org/monolithic/demo-report.pdf', // TODO: hosted path to the real PDF
        videoThumbnail: 'https://media.preflight.dpdns.org/monolithic/demo-thumbnail.png', // TODO: ideally the score-reveal frame
        videoLink: 'https://media.preflight.dpdns.org/monolithic/demo.mp4',           // TODO: hosted mp4 (swap for an iframe if you host on Vimeo/YouTube instead)
        videoDuration: '0:36',
        videoMarjinTop: '12rem' // TODO: ideally the score-reveal frame
    },
    {
        id: 2,
        headline: "Another real run, this time on a single microservice.\nSame story: recorded start to finish, and the exact PDF it produced.",
        type: 'single-service',
        repo: 'AllaniMohamed/TestAI/testai-backend/user-service',
        description: "Spring Boot 3.2.2 microservice (user-service); Dockerized but lacks prod hardening, CI/CD, and secret management.",
        score: 54,
        scoreColor: 'var(--signal-warning)',
        scanTime: '2m',
        pdfUrl: 'https://media.preflight.dpdns.org/single-service/demo-report.pdf',
        videoThumbnail: 'https://media.preflight.dpdns.org/single-service/demo-thumbnail.png',
        videoLink: 'https://media.preflight.dpdns.org/single-service/demo.mp4',
        videoDuration: '0:32',
        videoMarjinTop: '6.5rem'
    }
];

export default SAMPLE_REPORTS;