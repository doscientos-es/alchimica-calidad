import { describe, it, expect, vi } from 'vitest'
import { createClient } from '@supabase/supabase-js'
import { createSupabaseFileStorage } from '@doscientos/files-supabase'
import { POLITICA_ARCHIVOS, tipoArchivo, validarArchivo, rutaArchivo } from '../src/lib/politicaArchivos'
import { tienePermiso, cambiarPermiso, type Permiso } from '../src/lib/permisos'
vi.mock('../src/lib/auth',()=>({supabase:null}))
import { guardarAdjuntos, nombreVisible } from '../src/lib/anexos'

describe('Files 0.2.0 y adjuntos',()=>{
    it('infiere el tipo de un PDF sin MIME y rechaza vacíos, ejecutables, discrepancias y exceso de tamaño',()=>{
        const pdf=new File(['%PDF-1.7'], 'informe.pdf')
        expect(tipoArchivo(pdf)).toBe('application/pdf')
        expect(validarArchivo(pdf)).toBeNull()
        expect(validarArchivo(new File([], 'vacio.pdf'))).toMatch(/vacío/)
        expect(validarArchivo(new File(['x'], 'ejecutable.exe',{type:'application/octet-stream'}))).toBeTruthy()
        expect(validarArchivo(new File(['x'], 'imagen.png',{type:'application/pdf'}))).toMatch(/coincide/)
        expect(validarArchivo(new File([new Uint8Array(20*1024*1024+1)],'grande.pdf',{type:'application/pdf'}))).toMatch(/20 MB/)
    })
    it('preserva nombres antiguos y asigna una ruta segura y estable por archivo/reintento',()=>{
        const f=new File(['a'],'prueba con ñ.pdf')
        const carpeta='10000000-0000-4000-8000-000000000001/ensayos'
        const ruta=rutaArchivo(carpeta,f)
        expect(rutaArchivo(carpeta,f)).toBe(ruta)
        expect(ruta.startsWith(carpeta+'/')).toBe(true)
        expect(ruta).not.toContain('ñ')
        expect(nombreVisible('1798100000000-antiguo.pdf')).toBe('antiguo.pdf')
        expect(nombreVisible(ruta.split('/').at(-1)!)).toBe('prueba_con_n.pdf')
        expect(()=>rutaArchivo('../invalida',new File(['a'],'f.pdf'))).toThrow()
    })
    it('el SDK y el adaptador reales conservan éxitos parciales y solo reintentan el pendiente',async()=>{
        const peticiones: { url:string; init?:RequestInit }[]=[]
        let falla=true
        const cliente=createClient('https://files.example.invalid','public-test-key',{
            auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},
            global:{fetch:async(input,init)=>{
                const url=String(input);peticiones.push({url,init})
                if(url.includes('fallo.pdf')&&falla)return new Response(JSON.stringify({message:'Not allowed',statusCode:'403',error:'Forbidden'}),{status:403})
                if(url.includes('/object/sign/'))return new Response(JSON.stringify({signedURL:'/object/sign/reclamaciones/a.pdf?token=ficticio'}),{status:200})
                return new Response(JSON.stringify({Key:'reclamaciones/prueba',Id:'file-id'}),{status:200})
            }},
        })
        const storage=createSupabaseFileStorage(cliente,{bucket:'reclamaciones',validation:POLITICA_ARCHIVOS})
        const a=new File(['%PDF-a'],'bien.pdf')
        const b=new File(['%PDF-b'],'fallo.pdf')
        const carpeta='10000000-0000-4000-8000-000000000001/ensayos'
        const primero=await guardarAdjuntos(storage,carpeta,{existentes:[],nuevos:[a,b],borrar:[]})
        expect(primero.adjuntos.existentes).toHaveLength(1)
        expect(primero.adjuntos.nuevos).toEqual([b])
        expect(primero.fallos).toHaveLength(1)
        falla=false
        const segundo=await guardarAdjuntos(storage,carpeta,primero.adjuntos)
        expect(segundo.adjuntos.existentes).toHaveLength(2)
        expect(segundo.adjuntos.nuevos).toHaveLength(0)
        expect(segundo.fallos).toHaveLength(0)
        expect(peticiones.filter(p=>p.url.includes('bien.pdf'))).toHaveLength(1)
        const intentos=peticiones.filter(p=>p.url.includes('fallo.pdf'))
        expect(intentos).toHaveLength(2)
        expect(intentos[0].url).toBe(intentos[1].url)
        const cuerpo=intentos[0].init!.body as FormData
        const blob=[...cuerpo.values()].find(v=>v instanceof Blob) as Blob
        expect(blob).toBeInstanceOf(Blob)
        expect(blob.type).toBe('application/pdf')
        const link=await storage.getDownloadUrl(segundo.adjuntos.existentes[0].ruta,{expiresIn:60,download:'prueba.pdf'})
        expect(link.url).toContain('token=ficticio')
        const firmado=peticiones.find(p=>p.url.includes('/object/sign/'))!
        expect(JSON.parse(String(firmado.init?.body))).toEqual({expiresIn:60})
        expect(link.url).toContain('download=prueba.pdf')
    })
})
describe('Permisos de la interfaz',()=>{
    const p: Permiso={rol:'almacen',seccion:'calidad',consultar:false,crear:false,editar:false,aprobar:false,ver_todas:false,reasignar:false}
    it('no concede acceso mientras falta el perfil, si está inactivo o si la fila corresponde a otro rol',()=>{
        expect(tienePermiso(null,[p],'calidad')).toBe(false)
        expect(tienePermiso({rol:'admin',nombre:'QA',activo:false},[],'calidad')).toBe(false)
        expect(tienePermiso({rol:'almacen',nombre:'QA',activo:true},[{...p,rol:'laboratorio',consultar:true}],'calidad')).toBe(false)
    })
    it('aprobar exige consultar y editar, y retirar lectura retira las demás acciones',()=>{
        const n=cambiarPermiso(p,'aprobar',true)
        expect(n).toMatchObject({consultar:true,editar:true,aprobar:true})
        expect(cambiarPermiso(n,'consultar',false)).toMatchObject({consultar:false,editar:false,aprobar:false})
    })
})


describe('Progreso real del adaptador Files',()=>{
    it('mantiene confirmando al 100 % hasta recibir la respuesta del servidor',async()=>{
        class XHR {
            static solicitudes: XHR[]=[]
            upload:{onprogress?: (event: {loaded:number;total:number;lengthComputable:boolean})=>void}={}
            status=200
            onload?:()=>void
            onerror?:()=>void
            onabort?:()=>void
            url=''
            open(_metodo:string,url:string){this.url=url}
            setRequestHeader(){}
            send(){XHR.solicitudes.push(this)}
            abort(){this.onabort?.()}
        }
        vi.stubGlobal('XMLHttpRequest',XHR)
        try {
            const cliente=createClient('https://files.example.invalid','public-test-key',{
                auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},
                global:{fetch:async()=>new Response(JSON.stringify({url:'/object/upload/sign/reclamaciones/qa.pdf?token=ficticio'}),{status:200})},
            })
            const storage=createSupabaseFileStorage(cliente,{bucket:'reclamaciones',validation:POLITICA_ARCHIVOS})
            const archivo=new File(['%PDF-ficticio'],'qa.pdf')
            const fases:{fase:string;porcentaje:number|null}[]=[]
            const pendiente=guardarAdjuntos(storage,'10000000-0000-4000-8000-000000000001/ensayos',
                {existentes:[],nuevos:[archivo],borrar:[]},(_archivo,p)=>fases.push(p))
            await vi.waitFor(()=>expect(XHR.solicitudes).toHaveLength(1))
            const req=XHR.solicitudes[0]
            expect(req.url).toContain('/object/upload/sign/')
            req.upload.onprogress?.({loaded:40,total:100,lengthComputable:true})
            expect(fases.at(-1)).toEqual({fase:'subiendo',porcentaje:40})
            req.upload.onprogress?.({loaded:70,total:0,lengthComputable:false})
            expect(fases.at(-1)).toEqual({fase:'subiendo',porcentaje:null})
            req.upload.onprogress?.({loaded:100,total:100,lengthComputable:true})
            expect(fases.at(-1)).toEqual({fase:'confirmando',porcentaje:100})
            expect(fases.some(p=>p.fase==='completado')).toBe(false)
            req.onload?.()
            const resultado=await pendiente
            expect(fases.at(-1)).toEqual({fase:'completado',porcentaje:100})
            expect(resultado.fallos).toEqual([])
            expect(resultado.adjuntos.nuevos).toEqual([])
        } finally {vi.unstubAllGlobals()}
    })
    it('un fallo después del 100 % no confirma el archivo y conserva el reintento',async()=>{
        class XHR {
            static solicitud: XHR
            upload:{onprogress?: (event: {loaded:number;total:number;lengthComputable:boolean})=>void}={}
            status=500
            onload?:()=>void
            open(){}
            setRequestHeader(){}
            send(){XHR.solicitud=this}
        }
        vi.stubGlobal('XMLHttpRequest',XHR)
        try{
            const cliente=createClient('https://files.example.invalid','public-test-key',{
                auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},
                global:{fetch:async()=>new Response(JSON.stringify({url:'/object/upload/sign/reclamaciones/error.pdf?token=ficticio'}),{status:200})},
            })
            const storage=createSupabaseFileStorage(cliente,{bucket:'reclamaciones',validation:POLITICA_ARCHIVOS})
            const archivo=new File(['%PDF-error'],'error.pdf')
            const fases:{fase:string;porcentaje:number|null}[]=[]
            const pendiente=guardarAdjuntos(storage,'10000000-0000-4000-8000-000000000001/ensayos',
                {existentes:[],nuevos:[archivo],borrar:[]},(_archivo,p)=>fases.push(p))
            await vi.waitFor(()=>expect(XHR.solicitud).toBeTruthy())
            XHR.solicitud.upload.onprogress?.({loaded:100,total:100,lengthComputable:true})
            XHR.solicitud.onload?.()
            const resultado=await pendiente
            expect(fases.at(-1)).toEqual({fase:'error',porcentaje:null})
            expect(resultado.adjuntos.nuevos).toEqual([archivo])
            expect(resultado.adjuntos.existentes).toEqual([])
            expect(resultado.fallos).toHaveLength(1)
        }finally{vi.unstubAllGlobals()}
    })
})
