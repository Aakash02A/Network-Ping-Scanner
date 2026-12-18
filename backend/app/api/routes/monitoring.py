from datetime import datetime
from typing import Literal
from fastapi import APIRouter, HTTPException, Query, Request, Response, status
from app.schemas.monitoring import *

router=APIRouter(prefix='/monitoring',tags=['monitoring'])
def svc(request): return request.app.state.monitoring_service
def repo(request): return svc(request).repository
def missing(): return HTTPException(404,detail={'code':'session_not_found','message':'Monitoring session was not found'})
def error(code,msg,status_code=409): return HTTPException(status_code,detail={'code':code,'message':msg})

@router.get('/sessions',response_model=SessionList)
async def list_sessions(request:Request): return {'items':repo(request).list_sessions()}

@router.post('/sessions',response_model=SessionResponse,status_code=201)
async def create_session(body:SessionCreate,request:Request):
    try: return svc(request).create(body.name,body.interval_seconds,body.timeout_ms,body.concurrency)
    except ValueError as exc: raise error('invalid_monitoring_configuration',str(exc),422) from exc

@router.get('/sessions/{sid}',response_model=SessionResponse)
async def get_session(sid:str,request:Request):
    item=repo(request).get_session(sid)
    if item is None: raise missing()
    return item

@router.post('/sessions/{sid}/start',response_model=SessionResponse)
async def start(sid:str,request:Request):
    try: return svc(request).start(sid)
    except LookupError as exc: raise missing() from exc
    except ValueError as exc: raise error('session_requires_enabled_target',str(exc)) from exc
    except RuntimeError as exc: raise error('session_already_running',str(exc)) from exc

@router.post('/sessions/{sid}/stop',response_model=SessionResponse)
async def stop(sid:str,request:Request):
    try: return await svc(request).stop(sid)
    except LookupError as exc: raise missing() from exc

@router.delete('/sessions/{sid}',status_code=204)
async def delete(sid:str,request:Request):
    try: svc(request).delete(sid)
    except LookupError as exc: raise missing() from exc
    except RuntimeError as exc: raise error('session_running',str(exc)) from exc
    return Response(status_code=204)

@router.get('/sessions/{sid}/targets',response_model=TargetList)
async def list_targets(sid:str,request:Request):
    if repo(request).get_session(sid) is None: raise missing()
    return {'items':repo(request).targets(sid)}

@router.post('/sessions/{sid}/targets',response_model=TargetList,status_code=201)
async def add_targets(sid:str,body:TargetCreate,request:Request):
    existing=repo(request).get_session(sid)
    if existing is None: raise missing()
    if len({*body.device_ids}) != len(body.device_ids): raise error('duplicate_device_ids','Device IDs must be unique',422)
    if len(existing['targets'])+len(body.device_ids)>256: raise error('target_limit_reached','A monitoring session supports at most 256 targets',422)
    try: items=repo(request).add_targets(sid,body.device_ids)
    except LookupError as exc: raise error('device_not_found',f'Device {exc.args[0]} was not found',404) from exc
    return {'items':items}

@router.patch('/sessions/{sid}/targets/{tid}',response_model=TargetList)
async def patch_target(sid:str,tid:str,body:TargetUpdate,request:Request):
    if repo(request).get_session(sid) is None: raise missing()
    if not repo(request).update_target(sid,tid,body.enabled): raise HTTPException(404,detail={'code':'target_not_found','message':'Monitoring target was not found'})
    return {'items':repo(request).targets(sid)}

@router.delete('/sessions/{sid}/targets/{tid}',status_code=204)
async def remove_target(sid:str,tid:str,request:Request):
    if repo(request).get_session(sid) is None: raise missing()
    if not repo(request).delete_target(sid,tid): raise HTTPException(404,detail={'code':'target_not_found','message':'Monitoring target was not found'})
    return Response(status_code=204)

async def observation_query(request,session_id=None,device_id=None,outcome=None,start_time=None,end_time=None,limit=50,offset=0):
    for value in (start_time,end_time):
        if value:
            try: datetime.fromisoformat(value.replace('Z','+00:00'))
            except ValueError: raise error('invalid_time_range','Times must be ISO-8601',422)
    if start_time and end_time and start_time>end_time: raise error('invalid_time_range','start_time must not be later than end_time',422)
    items,total=repo(request).observations(session_id=session_id,device_id=device_id,outcome=outcome,start_time=start_time,end_time=end_time,limit=limit,offset=offset)
    return {'items':items,'total':total,'limit':limit,'offset':offset}

@router.get('/observations',response_model=ObservationList)
async def observations(request:Request,session_id:str|None=None,device_id:str|None=None,outcome:Literal['response','no_response','error']|None=None,start_time:str|None=None,end_time:str|None=None,limit:int=Query(50,ge=1,le=100),offset:int=Query(0,ge=0)):
    return await observation_query(request,session_id,device_id,outcome,start_time,end_time,limit,offset)

@router.get('/sessions/{sid}/observations',response_model=ObservationList)
async def session_observations(sid:str,request:Request,start_time:str|None=None,end_time:str|None=None,outcome:Literal['response','no_response','error']|None=None,limit:int=Query(50,ge=1,le=100),offset:int=Query(0,ge=0)):
    if repo(request).get_session(sid) is None: raise missing()
    return await observation_query(request,sid,None,outcome,start_time,end_time,limit,offset)

@router.get('/devices/{did}/observations',response_model=ObservationList)
async def device_observations(did:str,request:Request,start_time:str|None=None,end_time:str|None=None,outcome:Literal['response','no_response','error']|None=None,limit:int=Query(50,ge=1,le=100),offset:int=Query(0,ge=0)):
    return await observation_query(request,None,did,outcome,start_time,end_time,limit,offset)

@router.get('/status',response_model=CurrentResponse)
async def current_status(request:Request): return repo(request).current()
