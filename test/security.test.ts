import { beforeAll, afterAll, describe, it, expect } from 'vitest'
import { PGlite } from '@electric-sql/pglite'
import { readFileSync, readdirSync } from 'node:fs'

let db: PGlite
const admin='00000000-0000-4000-8000-000000000001'
const almacen='00000000-0000-4000-8000-000000000002'
const laboratorio='00000000-0000-4000-8000-000000000003'
const tecnico='00000000-0000-4000-8000-000000000004'
const rAlmacen='10000000-0000-4000-8000-000000000001'
const rLab='10000000-0000-4000-8000-000000000002'
async function como<T>(id: string, fn: () => Promise<T>): Promise<T> {
    await db.query("select set_config('request.jwt.claim.sub', $1, false)", [id])
    await db.exec('set role authenticated')
    try { return await fn() } finally { await db.exec('reset role'); await db.exec("select set_config('request.jwt.claim.sub', '', false)") }
}
beforeAll(async () => {
    db=new PGlite()
    await db.exec(
        "create role anon; create role authenticated; create schema auth; create schema storage;" +
        "create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;" +
        "create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb default '{}');" +
        "create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);" +
        "create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text,metadata jsonb);" +
        "alter table storage.objects enable row level security;" +
        "grant usage on schema public,auth,storage to authenticated,anon; grant execute on function auth.uid() to authenticated,anon;"
    )
    const dir=new URL('../supabase/migrations/', import.meta.url)
    for (const name of readdirSync(dir).filter(x=>x.endsWith('.sql')).sort()) {
        try { await db.exec(readFileSync(new URL(name,dir),'utf8')) }
        catch(e) { throw new Error('Migration failed: '+name,{cause:e}) }
    }
    await db.exec('grant select,insert,update,delete on all tables in schema public,storage to authenticated; grant usage,select on all sequences in schema public to authenticated;')
    for(const [id,rol] of [[admin,'admin'],[almacen,'almacen'],[laboratorio,'laboratorio'],[tecnico,'tecnico']]){
        await db.query("insert into auth.users(id,email) values($1,$2)",[id,rol+'@example.invalid'])
        await db.query("update public.profiles set rol=$2,nombre=$2 where id=$1",[id,rol])
    }
    await db.query("insert into public.reclamaciones(id,numero,departamento) values($1,'QA-ALMACEN','almacen'),($2,'QA-LAB','laboratorio')",[rAlmacen,rLab])
    await db.query("insert into public.reclamacion_circuito(reclamacion_id,codigo,destino,notas) values($1,'1.0','Almacén','Solo almacén'),($2,'2.0','Laboratorio','Solo laboratorio')",[rAlmacen,rLab])
    await db.query("insert into storage.objects(bucket_id,name) values('reclamaciones',$1),('reclamaciones',$2)",[rAlmacen+'/fotos/a.png',rLab+'/fotos/b.png'])
    await db.exec("insert into public.productos(id,nombre) values('20000000-0000-4000-8000-000000000001','QA producto')")
},60000)
afterAll(async()=>{ await db?.close() })
describe('DEV-375: políticas reales con identidades distintas',()=>{
    it('cada departamento ve únicamente su reclamación y no la ajena por ID',async()=>{
        for(const [id,propio,ajeno] of [[almacen,rAlmacen,rLab],[laboratorio,rLab,rAlmacen]]){
            await como(id,async()=>{
                expect((await db.query('select id from public.reclamaciones')).rows).toEqual([{id:propio}])
                expect((await db.query('select id from public.reclamaciones where id=$1',[ajeno])).rows).toEqual([])
                expect((await db.query('select reclamacion_id from public.reclamacion_circuito')).rows).toEqual([{reclamacion_id:propio}])
            })
        }
    })
    it('los adjuntos tienen el mismo ámbito y no se pueden añadir a una reclamación ajena',async()=>{
        await como(almacen,async()=>{
            expect((await db.query('select name from storage.objects')).rows).toEqual([{name:rAlmacen+'/fotos/a.png'}])
            await expect(db.query("insert into storage.objects(bucket_id,name) values('reclamaciones',$1)",[rLab+'/fotos/ajena.png'])).rejects.toThrow()
            await expect(db.query("insert into storage.objects(bucket_id,name) values('reclamaciones','ruta-invalida/foto.png')")).rejects.toThrow()
        })
    })
    it('Almacén no recibe datos de Calidad ni puede crearlos por API directa',async()=>{
        await como(almacen,async()=>{
            expect((await db.query('select * from public.productos')).rows).toEqual([])
            await expect(db.query("insert into public.productos(nombre) values('No autorizado')")).rejects.toThrow()
            expect((await db.query("select * from public.historial where tipo='Lote'")).rows).toEqual([])
        })
    })
    it('el operativo edita su reclamación, pero no la ajena, ni reasigna ni firma',async()=>{
        await como(almacen,async()=>{
            expect((await db.query("update public.reclamaciones set descripcion='QA editado' where id=$1 returning id",[rAlmacen])).rows).toHaveLength(1)
            expect((await db.query("update public.reclamaciones set descripcion='No permitido' where id=$1 returning id",[rLab])).rows).toHaveLength(0)
            await expect(db.query("update public.reclamaciones set departamento='laboratorio' where id=$1",[rAlmacen])).rejects.toThrow(/reasignar/)
            await expect(db.query("update public.reclamaciones set area_fecha=current_date where id=$1",[rAlmacen])).rejects.toThrow(/aprobar/)
        })
    })
    it('solo el administrador cambia permisos y la nueva concesión se aplica en base de datos',async()=>{
        await como(almacen,async()=>{
            expect((await db.query("update public.role_permissions set consultar=true where rol='almacen' and seccion='calidad' returning rol")).rows).toHaveLength(0)
            expect((await db.query("update public.profiles set rol='admin' where id=$1 returning id",[almacen])).rows).toHaveLength(0)
        })
        await como(admin,async()=>{
            expect((await db.query("update public.role_permissions set consultar=true where rol='almacen' and seccion='calidad' returning rol")).rows).toHaveLength(1)
        })
        await como(almacen,async()=>expect((await db.query('select nombre from public.productos')).rows).toEqual([{nombre:'QA producto'}]))
        await como(admin,async()=>{await db.exec("update public.role_permissions set consultar=false where rol='almacen' and seccion='calidad'")})
    })
    it('la vista global requiere concesión explícita y no concede reasignación',async()=>{
        await como(admin,async()=>{await db.exec("update public.role_permissions set ver_todas=true where rol='almacen' and seccion='reclamaciones'")})
        await como(almacen,async()=>{
            expect((await db.query('select id from public.reclamaciones')).rows).toHaveLength(2)
            await expect(db.query("update public.reclamaciones set departamento='almacen' where id=$1",[rLab])).rejects.toThrow(/reasignar/)
        })
        await como(admin,async()=>{await db.exec("update public.role_permissions set ver_todas=false where rol='almacen' and seccion='reclamaciones'")})
    })
    it('un administrador puede reasignar sin perder el registro',async()=>{
        await como(admin,async()=>{
            expect((await db.query("update public.reclamaciones set departamento='tecnico' where id=$1 returning id",[rLab])).rows).toHaveLength(1)
        })
        await como(laboratorio,async()=>expect((await db.query('select id from public.reclamaciones')).rows).toHaveLength(0))
        await como(tecnico,async()=>expect((await db.query('select id from public.reclamaciones')).rows).toEqual([{id:rLab}]))
        await como(admin,async()=>{await db.query("update public.reclamaciones set departamento='laboratorio' where id=$1",[rLab])})
    })
    it('el alta devuelve el ID y permite guardar circuito y adjuntos propios; rechaza otro departamento',async()=>{
        const nueva='10000000-0000-4000-8000-000000000003'
        await como(almacen,async()=>{
            expect((await db.query("insert into public.reclamaciones(id,numero,departamento) values($1,'QA-NUEVA','almacen') returning id",[nueva])).rows).toEqual([{id:nueva}])
            await db.query("insert into public.reclamacion_circuito(reclamacion_id,codigo,destino) values($1,'1.0','Almacén')",[nueva])
            await db.query("insert into storage.objects(bucket_id,name) values('reclamaciones',$1)",[nueva+'/fotos/qa.png'])
            await expect(db.exec("insert into public.reclamaciones(numero,departamento) values('QA-AJENA','laboratorio') returning id")).rejects.toThrow()
        })
        await db.query('delete from storage.objects where name=$1',[nueva+'/fotos/qa.png'])
        await db.query('delete from public.reclamaciones where id=$1',[nueva])
    })
    it('desactivar el perfil revoca datos, archivos y permisos efectivos',async()=>{
        await db.query('update public.profiles set activo=false where id=$1',[almacen])
        await como(almacen,async()=>{
            expect((await db.query('select * from public.reclamaciones')).rows).toEqual([])
            expect((await db.query('select * from storage.objects')).rows).toEqual([])
            expect((await db.query("select private.tiene_permiso('reclamaciones','consultar') as permite")).rows).toEqual([{permite:false}])
        })
        await db.query('update public.profiles set activo=true where id=$1',[almacen])
    })
    it('aprobar exige permiso aunque se tenga edición en la sección',async()=>{
        await como(tecnico,async()=>{
            await expect(db.exec("insert into public.no_conformidades(numero,descripcion,area_fecha) values('QA-NC','Prueba',current_date)")).rejects.toThrow(/aprobar/)
        })
        await como(laboratorio,async()=>{
            expect((await db.exec("insert into public.lotes(producto_id,numero,decision,responsable,fecha_revision) values('20000000-0000-4000-8000-000000000001','QA-L1','Aprobado','QA',current_date)"))).toBeTruthy()
        })
    })
})

