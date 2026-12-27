import { test, expect, type Page } from '@playwright/test'
const id='00000000-0000-4000-8000-000000000002'
const claim='10000000-0000-4000-8000-000000000001'
async function fixture(page:Page,rol:string){
    const accesses:string[]=[]
    const permissions=['panel','calidad','reclamaciones','proveedores','no_conformidad'].map(seccion=>({
        rol:rol==='admin'?'almacen':rol,seccion,consultar: seccion==='panel'||seccion==='reclamaciones'||(rol==='laboratorio'&&seccion==='calidad'),
        crear:seccion==='reclamaciones',editar:seccion==='reclamaciones',aprobar:false,ver_todas:false,reasignar:false,
    }))
    await page.addInitScript(({id})=>{
        const payload=btoa(JSON.stringify({sub:id,exp:4102444800,role:'authenticated'}))
        localStorage.setItem('sb-alchimica-fixture-auth-token',JSON.stringify({
            access_token:'eyJhbGciOiJIUzI1NiJ9.'+payload+'.fixture',token_type:'bearer',
            refresh_token:'fixture-refresh',expires_at:4102444800,expires_in:3600,
            user:{id,aud:'authenticated',role:'authenticated',email:'qa@example.invalid',user_metadata:{full_name:'Perfil QA'},app_metadata:{},created_at:'2026-12-27T00:00:00Z'},
        }))
    },{id})
    await page.route('https://alchimica-fixture.supabase.co/**',async route=>{
        const req=route.request(),url=new URL(req.url()),p=url.pathname
        accesses.push(p)
        const fulfill=(body:unknown,status=200)=>route.fulfill({status,contentType:'application/json',body:JSON.stringify(body)})
        if(p==='/auth/v1/user')return fulfill({id,email:'qa@example.invalid',user_metadata:{full_name:'Perfil QA'},app_metadata:{}})
        if(p==='/rest/v1/profiles')return fulfill({rol,nombre:'Perfil QA',activo:true})
        if(p==='/rest/v1/role_permissions'){
            if(req.method()==='PATCH'){
                const n=req.postDataJSON()
                return fulfill({...permissions.find(x=>x.seccion==='calidad'),...n})
            }
            return fulfill(permissions)
        }
        if(p==='/rest/v1/reclamaciones'){
            if(req.method()==='PATCH')return fulfill({id:claim})
            if(url.searchParams.has('id'))return fulfill({
                id:claim,numero:'QA-ALMACEN',departamento:rol,fecha_recepcion:'2026-12-27',estado:'Abierta',
                reclamacion_circuito:[],coste_producto:0,coste_portes:0,coste_personal:0,
            })
            return fulfill([{id:claim,numero:'QA-ALMACEN',departamento:rol,estado:'Abierta',coste_total:0}])
        }
        if(p==='/rest/v1/reclamacion_circuito')return fulfill([])
        if(p==='/storage/v1/object/list/reclamaciones')return fulfill([])
        return fulfill([])
    })
    return accesses
}
test('Almacén no ve Calidad y el acceso directo no monta su página',async({page})=>{
    const accesses=await fixture(page,'almacen')
    await page.goto('/control-calidad?lote=20000000-0000-4000-8000-000000000001')
    await expect(page.getByRole('alert')).toContainText('No tienes permiso')
    await expect(page.getByRole('complementary').getByRole('link',{name:'Control de Calidad',exact:true})).toHaveCount(0)
    expect(accesses).not.toContain('/rest/v1/productos')
    expect(accesses).not.toContain('/rest/v1/lotes')
})
test('un operativo no puede abrir Configuración',async({page})=>{
    await fixture(page,'almacen')
    await page.goto('/configuracion')
    await expect(page.getByRole('alert')).toContainText('Solo los administradores')
    await expect(page.getByRole('heading',{name:'Configuración de permisos'})).toHaveCount(0)
})
test('el administrador cambia la matriz y recibe el cambio persistido',async({page})=>{
    await fixture(page,'admin')
    await page.goto('/configuracion')
    const checkbox=page.getByRole('checkbox',{name:'Control de Calidad: Consultar',exact:true})
    await expect(checkbox).not.toBeChecked()
    const saved=page.waitForRequest(r=>r.method()==='PATCH'&&r.url().includes('role_permissions'))
    await checkbox.check()
    expect((await saved).postDataJSON()).toMatchObject({rol:'almacen',seccion:'calidad',consultar:true})
    await expect(checkbox).toBeChecked()
})
test('la bandeja se limita al departamento y los anexos listan las cuatro carpetas',async({page})=>{
    await fixture(page,'almacen')
    let query=''
    const carpetas=new Set<string>()
    page.on('request',req=>{
        if(req.url().includes('/rest/v1/reclamaciones'))query=req.url()
        if(req.url().includes('/storage/v1/object/list/reclamaciones'))carpetas.add(req.postDataJSON().prefix)
    })
    await page.goto('/reclamaciones')
    await expect(page.getByRole('heading',{name:'Reclamaciones de Almacén'})).toBeVisible()
    expect(new URL(query).searchParams.get('departamento')).toBe('eq.almacen')
    await page.getByRole('cell',{name:'QA-ALMACEN Almacén',exact:true}).click()
    await expect(page.getByRole('textbox',{name:/^Nº Reclamación/})).toHaveValue('QA-ALMACEN')
    await expect(page.getByRole('button',{name:'Dar conformidad',exact:true})).toHaveCount(3)
    await expect(page.getByRole('button',{name:'Dar conformidad',exact:true}).first()).toBeDisabled()
    expect([...carpetas].sort()).toEqual(['abono','albaran','ensayos','fotos'].map(x=>claim+'/'+x).sort())
})
test('móvil: solo muestra navegación autorizada',async({page})=>{
    await page.setViewportSize({width:375,height:812})
    await fixture(page,'almacen')
    await page.goto('/')
    await expect(page.getByRole('heading',{name:'Tus secciones'})).toBeVisible()
    await expect(page.getByRole('navigation',{name:'Navegación principal'}).getByRole('link',{name:'Calidad',exact:true})).toHaveCount(0)
    await expect(page.getByRole('navigation',{name:'Navegación principal'}).getByRole('link',{name:'Reclam.',exact:true})).toBeVisible()
})

