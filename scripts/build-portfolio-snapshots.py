"""Build dated official-data exports; no synthetic observations. Python standard library only."""
import gzip,csv,datetime,hashlib,html,io,json,math,pathlib,re,urllib.parse,urllib.request
from concurrent.futures import ThreadPoolExecutor
ROOT=pathlib.Path(__file__).resolve().parents[1]
def get(url):
 return urllib.request.urlopen(url,timeout=60).read()
def save(name,obj):
 (ROOT/'data'/name).write_text(json.dumps(obj,indent=2)+'\n')
now=datetime.datetime.now(datetime.timezone.utc).isoformat()
cohort="createddate >= '2024-01-01T00:00:00' and createddate < '2025-01-01T00:00:00'"
base=lambda s:'$select='+urllib.parse.quote(s,safe="~()*!.'-")+'&$where='+urllib.parse.quote(cohort,safe="~()*!.'-")
queries=[base('count(*) as count'),base('status,count(*) as count')+'&$group=status&$order='+urllib.parse.quote('count DESC'),base('requesttype,count(*) as count')+'&$group=requesttype&$order='+urllib.parse.quote('count DESC')+'&$limit=8',base('count(distinct requesttype) as count'),base('count(distinct owner) as count'),base('requestsource,count(*) as count')+'&$group=requestsource&$order='+urllib.parse.quote('count DESC')+'&$limit=8',base('date_extract_m(createddate) as month,count(*) as count')+'&$group='+urllib.parse.quote('date_extract_m(createddate)',safe='()')+'&$order=month']
# Keys are canonical decoded query parameters, independent of URL escaping.
key=lambda q:json.dumps(sorted(urllib.parse.parse_qsl(q)),separators=(',',':'))
with ThreadPoolExecutor(max_workers=4) as pool:
 results=list(pool.map(lambda q:json.loads(get('https://data.lacity.org/resource/b7dx-7gc3.json?'+q)),queries))
assert sum(int(x['count']) for x in results[-1])==int(results[0][0]['count'])
save('myla311-summary.json',dict(retrievedAt=now,source='https://data.lacity.org/resource/b7dx-7gc3.json',cohort=cohort,queries={key(q):r for q,r in zip(queries,results)}))
print('Verified LA summary:',results[0],flush=True)
# NLR's documented public demonstration key; no private credentials required.
API='https://developer.nlr.gov/api/alt-fuel-stations/v1.json'
params=urllib.parse.urlencode(dict(api_key='DEMO_KEY',fuel_type='ELEC',state='AZ,CA,CO,NV,UT',access='public',status='E',limit='all'))
raw=get(API+'?'+params); response=json.loads(raw); rows=response['fuel_stations']
assert len(rows)==response['total_results'] and len(rows)>100
fields=['id','station_name','city','state','latitude','longitude','status_code','access_code','ev_level1_evse_num','ev_level2_evse_num','ev_dc_fast_num','ev_network']
records=[{f:r.get(f) for f in fields} for r in rows]
assert all(r['status_code']=='E' and r['access_code']=='public' for r in records)
gzip.open(ROOT/'data/ev-stations.json.gz','wt').write(json.dumps(dict(retrievedAt=now,source=API,sha256=hashlib.sha256(raw).hexdigest(),filters='Electric; available (E); public; AZ, CA, CO, NV, UT',records=records),separators=(',',':')))
print('Verified public AFDC station records:',len(records),flush=True)
