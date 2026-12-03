import { NavLink, Outlet } from 'react-router-dom'
import { useAuth } from '../AuthContext'

export default function AdminLayout() {
  const { user, logout } = useAuth()

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand-title">Sabrina Decker</div>
        <p className="brand-sub">Agenda do studio</p>
        <nav className="nav-list">
          <NavLink className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`} to="/agendamentos">
            Agendamentos
          </NavLink>
          <NavLink className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`} to="/clientes">
            Clientes
          </NavLink>
          <NavLink className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`} to="/servicos">
            Serviços
          </NavLink>
        </nav>
      </aside>
      <main className="main">
        <div className="topbar">
          <div>
            <strong>{user?.name || 'Dona'}</strong>
            <div className="muted">{user?.email}</div>
          </div>
          <button type="button" className="secondary" onClick={logout}>
            Sair
          </button>
        </div>
        <Outlet />
      </main>
    </div>
  )
}
