const crypto=require('node:crypto'),mongoose=require('mongoose');
const User=require('../models/user.model'),security=require('./account-security.service'),{HttpError}=require('../utils/errors');
const Session=mongoose.model('BrowserSession',new mongoose.Schema({
  digest:{type:String,required:true,unique:true},user:{type:mongoose.Schema.Types.ObjectId,required:true},
  version:Number,mfa:Boolean,expiresAt:{type:Date,expires:0}
}));
const cookie='koinonia_refresh',lifetime=30*86400000;
const options={path:'/api/auth',httpOnly:true,secure:true,sameSite:'none',partitioned:true};
const digest=value=>crypto.createHash('sha256').update(value).digest('hex');
const current=req=>String(req.headers.cookie||'').split(';').map(v=>v.trim()).find(v=>v.startsWith(cookie+'='))?.slice(cookie.length+1);
async function revoke(req){const value=current(req);if(value)await Session.deleteOne({digest:digest(value)});}
exports.start=async(req,res,user,mfa,remember)=>{
 const value=crypto.randomBytes(32).toString('hex');
 await revoke(req);
 await Session.create({digest:digest(value),user:user._id,version:user.sessionVersion||0,mfa,expiresAt:new Date(Date.now()+lifetime)});
 res.cookie(cookie,value,{...options,...(remember?{maxAge:lifetime}:{})});
 return res.set('Cache-Control','no-store').json({...require('../controllers/auth.controller').session(user,req.app.locals.config,mfa),remember:!!remember});
};
exports.guard=(req,res,next)=>req.get('X-Session-Request')==='1'?next():res.sendStatus(403);
exports.refresh=async(req,res)=>{
 const value=current(req),row=value&&await Session.findOne({digest:digest(value),expiresAt:{$gt:new Date()}});
 const user=row&&await User.findById(row.user).select('+sessionVersion');
 if(!user?.active||user.invitationPending||security.required(user,req.app.locals.config)||row.version!==(user.sessionVersion||0)||(req.body?.subject&&req.body.subject!==user.id))
   throw new HttpError(401,'SESSION_EXPIRED','Tu sesión terminó.');
 res.set('Cache-Control','no-store').json(require('../controllers/auth.controller').session(user,req.app.locals.config,row.mfa));
};
exports.logout=async(req,res)=>{await revoke(req);res.clearCookie(cookie,options).sendStatus(204);};
