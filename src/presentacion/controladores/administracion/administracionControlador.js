'use strict';
const servicio=require('../../../logica/administracion/administracionServicio');
const {ROLES}=require('../../../config/roles');
const {renderizar}=require('../../middleware/vistas');
const {validarCampos}=require('../../middleware');
// Las operaciones POST validan CSRF globalmente; validación semántica en el servicio.
const actor=req=>req.session.usuario;
const fallo=(res,next,err,vista)=>{if(err.status&&err.status<500)return renderizar(res,next,`administracion/${vista}`,{error:err.message},err.status);next(err);};
const c={
 cuentas:async(req,res,next)=>{try{renderizar(res,next,'administracion/cuentas',{cuentas:await servicio.cuentas(),roles:Object.values(ROLES),error:null,resultado:null});}catch(e){next(e);}},
 crearCuenta:async(req,res,next)=>{try{const r=await servicio.crearCuenta(req.body,actor(req));renderizar(res,next,'administracion/cuentas',{cuentas:await servicio.cuentas(),roles:Object.values(ROLES),resultado:r,error:null});}catch(e){fallo(res,next,e,'cuentas');}},
 estadoCuenta:async(req,res,next)=>{try{await servicio.cambiarEstadoCuenta(req.params.id,req.body.Estado==='1',actor(req));res.redirect('/administracion/cuentas');}catch(e){next(e);}},
 turnos:async(req,res,next)=>{try{const [turnos,veterinarios]=await servicio.turnos();renderizar(res,next,'administracion/turnos',{turnos,veterinarios,error:null});}catch(e){next(e);}},
 guardarTurno:async(req,res,next)=>{try{await servicio.guardarTurno(req.body,actor(req));res.redirect('/administracion/turnos');}catch(e){fallo(res,next,e,'turnos');}},
 ausencia:async(req,res,next)=>{try{await servicio.ausencia(req.params.id,req.body.EstadoAusencia==='1',actor(req));res.redirect('/administracion/turnos');}catch(e){next(e);}},
 servicios:async(req,res,next)=>{try{const [servicios,categorias]=await servicio.servicios();renderizar(res,next,'administracion/servicios',{servicios,categorias,error:null});}catch(e){next(e);}},
 guardarServicio:async(req,res,next)=>{try{await servicio.guardarServicio(req.body,actor(req));res.redirect('/administracion/servicios');}catch(e){fallo(res,next,e,'servicios');}},
 estadoServicio:async(req,res,next)=>{try{await servicio.estadoServicio(req.params.id,req.body.Activo==='1',actor(req));res.redirect('/administracion/servicios');}catch(e){next(e);}},
 vacunas:async(req,res,next)=>{try{renderizar(res,next,'administracion/vacunas',{vacunas:await servicio.vacunas(),error:null});}catch(e){next(e);}},
 guardarVacuna:async(req,res,next)=>{try{await servicio.guardarVacuna(req.body,actor(req));res.redirect('/administracion/vacunas');}catch(e){fallo(res,next,e,'vacunas');}},
};
module.exports=c;
