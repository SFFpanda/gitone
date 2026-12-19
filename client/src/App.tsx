import { HashRouter, Link, NavLink, Route, Routes } from 'react-router-dom';
import Home from './pages/Home';
import Simulators from './pages/Simulators';
import ActionPotentialSim from './simulators/actionPotential/ActionPotentialSim';
import CardiacSim from './simulators/cardiac/CardiacSim';
import GlucoseSim from './simulators/glucose/GlucoseSim';
import OxygenSim from './simulators/oxygen/OxygenSim';
import PharmacokineticsSim from './simulators/pharmacokinetics/PharmacokineticsSim';
import './App.css';

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="shell">
      <header className="topbar">
        <Link to="/" className="brand">
          <svg viewBox="0 0 32 32" width="26" height="26" aria-hidden="true">
            <circle cx="16" cy="16" r="15" fill="var(--red)" />
            <path d="M5 17h6l2-6 4 12 3-9 2 3h5" fill="none" stroke="var(--on-accent)" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          PhysioLab
        </Link>
        <nav>
          <NavLink to="/simulators">Simulators</NavLink>
          <span className="soon" title="Planned">Patient</span>
          <span className="soon" title="Planned">Learn</span>
          <span className="soon" title="Planned">Classroom</span>
        </nav>
      </header>

      <main>{children}</main>

      <footer className="sitefoot">
        <div className="wrap">
          <p>
            PhysioLab is an educational tool. Its models are simplified teaching models and must not be used
            for clinical decisions.
          </p>
        </div>
      </footer>
    </div>
  );
}

export default function App() {
  return (
    <HashRouter>
      <Shell>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/simulators" element={<Simulators />} />
          <Route path="/simulators/pharmacokinetics" element={<PharmacokineticsSim />} />
          <Route path="/simulators/action-potential" element={<ActionPotentialSim />} />
          <Route path="/simulators/cardiac-cycle" element={<CardiacSim />} />
          <Route path="/simulators/oxygen-curve" element={<OxygenSim />} />
          <Route path="/simulators/glucose-insulin" element={<GlucoseSim />} />
          <Route path="*" element={<Home />} />
        </Routes>
      </Shell>
    </HashRouter>
  );
}
