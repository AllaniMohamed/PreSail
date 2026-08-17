import { Outlet } from 'react-router-dom';
import MarketingNav from '@/components/MarketingNav.jsx';
import SiteFooter from '@/components/SiteFooter.jsx';
import '../marketing.css';
import {useState} from "react";
import LoginComponent from "@/components/LoginComponent.jsx";

// Shared shell for the marketing routes (/, /pricing, /docs).
// Renders MarketingNav + SiteFooter once; the matched page renders via <Outlet />.
export default function MarketingLayout() {
    const [login, setLogin] = useState(false);

    return (
        <div className="mkt-page">
            <MarketingNav showLogin={() => setLogin(true)} />
            <Outlet context={{ login, setLogin }} />
            {login && <LoginComponent onClose={() => setLogin(false)} />}
            <SiteFooter />
        </div>
    );
}