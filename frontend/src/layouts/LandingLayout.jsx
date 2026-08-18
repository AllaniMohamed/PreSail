import { Outlet } from 'react-router-dom';
import MarketingNav from '@/components/MarketingNav.jsx';
import SiteFooter from '@/components/SiteFooter.jsx';
import '../marketing.css';
import { useNavigate } from 'react-router-dom';
import { useState, useEffect } from "react";
import LoginComponent from "@/components/LoginComponent.jsx";

// Shared shell for the marketing routes (/, /pricing, /docs).
// Renders MarketingNav + SiteFooter once; the matched page renders via <Outlet />.
export default function LandingLayout({ theme, toggleTheme }) {
    const [login, setLogin] = useState(false);
    const [user, setUser] = useState(null);
    const navigate = useNavigate();
    const openLogin = () => setLogin(true)
    const goToAnalyze = () => navigate('/analyze');
    // { name, email, avatarUrl, credits }
    useEffect(() => {
        fetch('/api/auth/me', { credentials: 'include' })
            .then(res => res.ok ? res.json() : null)
            .then(data => { if (data){ setUser(data); setLogin(true); } })
            .catch(setLogin(false));
    }, []);
    
    useEffect(() => {
        if (user) {
            setLogin(false);
        }
    }, [user]);
    
    return (
        <div className="mkt-page">
            <MarketingNav
                user={user}
                loginFunc={openLogin}
                analyzeFunc={goToAnalyze}
                theme={theme}
                toggleTheme={toggleTheme}
            />
            <Outlet context={{ login: user !== null, openLogin , goToAnalyze, theme }} />
            {login && <LoginComponent onClose={() => setLogin(false)} theme={theme} />}
            <SiteFooter theme={theme} />
        </div>
    );
}