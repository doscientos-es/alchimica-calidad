import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Routes, Route } from 'react-router-dom'
import './index.css'
import App from './App.tsx'
import { Configuracion } from './pages/Configuracion'
import { Panel } from './pages/Panel.tsx'
import { ControlCalidad } from './pages/ControlCalidad.tsx'
import { AperturaReclamaciones } from './pages/AperturaReclamaciones.tsx'
import { AsistenteProveedores } from './pages/AsistenteProveedores.tsx'
import { InformeNoConformidad } from './pages/InformeNoConformidad.tsx'
import { Login } from './pages/Login.tsx'
import { Admin } from './pages/Admin.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<Login/>}/>
        {/* App es el marco común (menú lateral y barra superior); cada página se pinta dentro */}
        <Route element={<App/>}>
          <Route path="/" element={<Panel/>}/>
          <Route path="/control-calidad" element={<ControlCalidad/>}/>
          <Route path="/reclamaciones" element={<AperturaReclamaciones/>}/>
          <Route path="/proveedores" element={<AsistenteProveedores/>}/>
          <Route path="/no-conformidad" element={<InformeNoConformidad/>}/>
          <Route path="/admin" element={<Admin/>}/>
          <Route path="/configuracion" element={<Configuracion/>}/>
        </Route>
      </Routes>
    </BrowserRouter>
  </StrictMode>
)
