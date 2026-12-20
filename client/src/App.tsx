import { HashRouter, Link, NavLink, Route, Routes, useNavigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './auth/AuthContext';
import Dashboard from './pages/Dashboard';
import Home from './pages/Home';
import Learn from './pages/Learn';
import LessonPlayer from './learn/LessonPlayer';
import VirtualPatient from './patient/VirtualPatient';
import SharedExperimentPage from './pages/SharedExperiment';
import SignIn from './pages/SignIn';
import Simulators from './pages/Simulators';
import AcidBaseSim from './simulators/acidBase/AcidBaseSim';
import ActionPotentialSim from './simulators/actionPotential/ActionPotentialSim';
import BaroreflexSim from './simulators/baroreflex/BaroreflexSim';
import BloodFlowSim from './simulators/bloodFlow/BloodFlowSim';
import CardiacSim from './simulators/cardiac/CardiacSim';
import GlucoseSim from './simulators/glucose/GlucoseSim';
import NephronSim from './simulators/nephron/NephronSim';
import OxygenSim from './simulators/oxygen/OxygenSim';
import SpirometrySim from './simulators/spirometry/SpirometrySim';
import ThyroidSim from './simulators/thyroid/ThyroidSim';
import SynapseSim from './simulators/synapse/SynapseSim';
import ReflexSim from './simulators/reflex/ReflexSim';
import MuscleSim from './simulators/muscle/MuscleSim';
import ImmuneSim from './simulators/immune/ImmuneSim';
import PharmacokineticsSim from './simulators/pharmacokinetics/PharmacokineticsSim';
import './App.css';

function AccountMenu() {
  const { user, loading, signOut } = useAuth();
  const navigate = useNavigate();

  if (loading) return <span className="account"><span className="soon">…</span></span>;

  if (!user) {
    return (
      <span className="account">
        <NavLink to="/signin">Sign in</NavLink>
        <NavLink to="/signup" className="joinlink">Join</NavLink>
      </span>
    );
  }

  return (
    <span className="account">
      <NavLink to="/dashboard">{user.name.split(' ')[0]}</NavLink>
      <button
        className="signout"
        onClick={() => {
          signOut();
          navigate('/');
        }}
      >
        Sign out
      </button>
    </span>
  );
}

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
          <NavLink to="/patient">Patient</NavLink>
          <NavLink to="/learn">Learn</NavLink>
          <span className="soon" title="Planned">Classroom</span>
          <AccountMenu />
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
    <AuthProvider>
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
            <Route path="/simulators/blood-flow" element={<BloodFlowSim />} />
            <Route path="/simulators/baroreflex" element={<BaroreflexSim />} />
            <Route path="/simulators/spirometry" element={<SpirometrySim />} />
            <Route path="/simulators/acid-base" element={<AcidBaseSim />} />
            <Route path="/simulators/nephron" element={<NephronSim />} />
            <Route path="/simulators/thyroid" element={<ThyroidSim />} />
            <Route path="/simulators/synapse" element={<SynapseSim />} />
            <Route path="/simulators/reflex" element={<ReflexSim />} />
            <Route path="/simulators/muscle" element={<MuscleSim />} />
            <Route path="/simulators/immune" element={<ImmuneSim />} />
            <Route path="/learn" element={<Learn />} />
            <Route path="/learn/:lessonId" element={<LessonPlayer />} />
            <Route path="/patient" element={<VirtualPatient />} />
            <Route path="/signin" element={<SignIn mode="signin" />} />
            <Route path="/signup" element={<SignIn mode="signup" />} />
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/shared/:shareId" element={<SharedExperimentPage />} />
            <Route path="*" element={<Home />} />
          </Routes>
        </Shell>
      </HashRouter>
    </AuthProvider>
  );
}
