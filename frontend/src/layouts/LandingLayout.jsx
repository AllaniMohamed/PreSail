import { Outlet } from 'react-router-dom';
import MarketingNav from '@/components/landing/MarketingNav.jsx';
import SiteFooter from '@/components/landing/SiteFooter.jsx';
import '@/marketing.css';
import { useNavigate } from 'react-router-dom';
import { useState, useEffect } from "react";
import LoginComponent from "@/components/landing/LoginComponent.jsx";

// Shared shell for the marketing routes (/, /pricing, /docs).
// Renders MarketingNav + SiteFooter once; the matched page renders via <Outlet />.
export default function LandingLayout({ theme, toggleTheme }) {
    const [login, setLogin] = useState(false);
    const [user, setUser] = useState(null);
    const navigate = useNavigate();
    const openLogin = () => setLogin(true)
    const goToPreflight = () => navigate('/main');
    // { name, email, avatarUrl, credits }
    useEffect(() => {
        fetch('/api/auth/me', { credentials: 'include' })
            .then(res => res.ok ? res.json() : null)
            .then(data => { if (data){ setUser(data); } })
            .catch(() => {});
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
                analyzeFunc={goToPreflight}
                theme={theme}
                toggleTheme={toggleTheme}
            />
            <Outlet context={{ login: user !== null, openLogin , goToPreflight, theme }} />
            {login && <LoginComponent onClose={() => setLogin(false)} theme={theme} />}
            <SiteFooter theme={theme} />
        </div>
    );
}