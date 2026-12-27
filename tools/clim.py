import json,numpy as np,pandas as pd,io,urllib.request,concurrent.futures as cf,numcodecs
C="""London (Heathrow)|UK|51.478|-0.461
Manchester|UK|53.354|-2.275
Birmingham|UK|52.454|-1.748
Bristol|UK|51.383|-2.719
Cardiff|UK|51.397|-3.343
Plymouth|UK|50.355|-4.121
Camborne, Cornwall|UK|50.218|-5.327
Norwich|UK|52.676|1.283
Leeds|UK|53.866|-1.661
Newcastle|UK|55.038|-1.692
Edinburgh|UK|55.95|-3.373
Glasgow|UK|55.872|-4.433
Aberdeen|UK|57.202|-2.198
Aviemore, Highlands|UK|57.206|-3.827
Stornoway|UK|58.214|-6.325
Belfast|UK|54.657|-6.216
Dublin|Ireland|53.421|-6.27
Cork|Ireland|51.841|-8.491
Paris (Orly)|France|48.725|2.359
Lyon|France|45.726|5.091
Marseille|France|43.437|5.215
Brussels|Belgium|50.901|4.484
Amsterdam (Schiphol)|Netherlands|52.309|4.764
Berlin|Germany|52.38|13.522
Munich|Germany|48.354|11.786
Holzkirchen / Hohenpeissenberg|Germany|47.801|11.01
Zurich|Switzerland|47.378|8.566
Vienna|Austria|48.11|16.57
Innsbruck|Austria|47.26|11.344
Prague|Czechia|50.101|14.26
Warsaw|Poland|52.166|20.967
Copenhagen|Denmark|55.618|12.656
Stockholm|Sweden|59.652|17.918
Gothenburg|Sweden|57.663|12.28
Oslo|Norway|60.194|11.1
Bergen|Norway|60.293|5.218
Helsinki|Finland|60.317|24.963
Tallinn|Estonia|59.413|24.833
Reykjavik|Iceland|64.13|-21.941
Madrid|Spain|40.472|-3.561
Barcelona|Spain|41.297|2.078
Lisbon|Portugal|38.781|-9.136
Rome|Italy|41.8|12.239
Milan|Italy|45.63|8.723
Athens|Greece|37.936|23.944
New York (JFK)|USA|40.639|-73.762
Boston|USA|42.361|-71.01
Chicago|USA|41.995|-87.934
Minneapolis|USA|44.883|-93.229
Denver|USA|39.833|-104.658
Atlanta|USA|33.63|-84.442
Miami|USA|25.791|-80.316
Houston|USA|29.98|-95.36
Phoenix|USA|33.428|-112.004
Seattle|USA|47.444|-122.314
San Francisco|USA|37.62|-122.365
Anchorage|USA|61.169|-150.028
Toronto|Canada|43.677|-79.631
Montreal|Canada|45.47|-73.741
Vancouver|Canada|49.195|-123.184
Calgary|Canada|51.114|-114.02
Winnipeg|Canada|49.9|-97.24
Auckland|New Zealand|-37.008|174.792
Wellington|New Zealand|-41.327|174.805
Christchurch|New Zealand|-43.489|172.532
Sydney|Australia|-33.946|151.177
Melbourne|Australia|-37.673|144.843
Brisbane|Australia|-27.384|153.117
Hobart|Australia|-42.836|147.51
Tokyo (Haneda)|Japan|35.553|139.78
Sapporo|Japan|42.775|141.692
Beijing|China|40.08|116.585
Shanghai|China|31.143|121.805
Singapore|Singapore|1.35|103.994
Dubai|UAE|25.255|55.364
Santiago|Chile|-33.393|-70.786""".split("\n")
C=[c.split("|") for c in C]
h=pd.read_csv("hist.csv",dtype=str);h["LAT"]=h.LAT.astype(float);h["LON"]=h.LON.astype(float)
h=h[(h.BEGIN<"20100101")&(h.END>"20191231")]
def get(u):
    for i in range(3):
        try: return urllib.request.urlopen(u,timeout=40).read()
        except urllib.error.HTTPError as e:
            if e.code in(403,404): return None
        except Exception: pass
def cand(la,lo):
    d=np.hypot(h.LAT-la,(h.LON-lo)*np.cos(np.radians(la)))
    return [(h.USAF[i]+h.WBAN[i],h["STATION NAME"][i]) for i in d.sort_values().index[:4]if d[i]<.35]
def zz(base,meta,var,la,lo):
    m=meta[var+"/.zarray"];at=meta[var+"/.zattrs"]
    lats=np.linspace(-90,90,m["shape"][1]) if m["shape"][1]==361 else np.arange(m["shape"][1])-89.5
    n=m["shape"][2];lons=-180+np.arange(n)*360/n+(0 if n==576 else .5)
    i=int(abs(lats-la).argmin());j=int(abs(lons-lo).argmin());ch=m["chunks"]
    b=get(f"{base}/{var}/0.{i//ch[1]}.{j//ch[2]}")
    a=np.frombuffer(numcodecs.get_codec(m["compressor"]).decode(b),m["dtype"]).reshape(ch,order=m["order"])
    return a[:12,i%ch[1],j%ch[2]].astype(float),at
mm=json.load(open("power_merra2_climatology_temporal_utc.zarr.json"))["metadata"];sm=json.load(open("syn.json"))["metadata"]
B="https://nasa-power.s3.amazonaws.com/"
es=lambda t:np.where(t>=0,610.5*np.exp(17.269*t/(237.3+t)),610.5*np.exp(21.875*t/(265.5+t)))
def one(c):
    n,cc,la,lo=c;la=float(la);lo=float(lo);best=None
    for sid,nm in cand(la,lo):
        fs=[get(f"https://noaa-gsod-pds.s3.amazonaws.com/{y}/{sid}.csv") for y in range(2010,2020)]
        fs=[f for f in fs if f]
        if not fs: continue
        d=pd.concat([pd.read_csv(io.BytesIO(f)) for f in fs]);d=d[(d.TEMP<900)&(d.DEWP<900)]
        if best is None or len(d)>len(best[0])+100: best=(d,sid,nm)
        if len(d)>3500: break
    if best is None: return n+" NONE"
    d,sid,nm=best;d=d.copy();F=lambda x:(x-32)/1.8
    d["t"]=F(d.TEMP);d["td"]=F(d.DEWP);d["mx"]=F(d.MAX.where(d.MAX<900));d["mn"]=F(d.MIN.where(d.MIN<900));d["w"]=d.WDSP.where(d.WDSP<900)*.514444
    d["e"]=es(d.td);d["dt"]=pd.to_datetime(d.DATE);d["m"]=d.dt.dt.month
    d["wet"]=d.PRCP.where(d.PRCP<99)>.02
    g=d.groupby("m");T=g.t.mean()
    d["an"]=d.t-d.m.map(T);s=d.set_index("dt").an.asfreq("D");ac=s.corr(s.shift(1))
    ym=d.groupby([d.dt.dt.year,"m"]).t.mean().groupby("m").std()
    pr,pa=zz(B+"merra2/temporal/power_merra2_climatology_temporal_utc.zarr",mm,"PRECTOTCORR",la,lo)
    so,sa=zz(B+"syn1deg/temporal/power_syn1deg_climatology_temporal_utc.zarr",sm,"ALLSKY_SFC_SW_DWN",la,lo)
    r=lambda x,k=1:[round(float(v),k) for v in x]
    return dict(n=n,c=cc,la=round(la,2),lo=round(lo,2),el=round(float(d.ELEVATION.iloc[0])),st=sid,nm=nm,days=len(d),T=r(T),e=r(g.e.mean(),0),dr=r((g.mx.mean()-g.mn.mean())),sd=r(g.an.std()),ac=round(ac,2),w=r(g.w.mean()),wd=r(g.wet.mean(),2),pr=r(pr*86400 if "s-1" in str(pa.get("units"))else pr,2),so=r(so,2),u=[pa.get("units"),sa.get("units")])
print(mm["PRECTOTCORR/.zattrs"],sm.get("ALLSKY_SFC_SW_DWN/.zattrs"),sm.get("ALLSKY_SFC_SW_DWN/.zarray"))
with cf.ThreadPoolExecutor(16) as ex: R=list(ex.map(one,C))
json.dump(R,open("clim.json","w"))
for r in R:
    if isinstance(r,str): print(r);continue
    rh=[round(100*e/float(es(np.array(t)))) for t,e in zip(r["T"],r["e"])]
    print(r["n"],"|",r["nm"],r["days"],"T",r["T"][0],r["T"][6],"RH",rh[0],rh[6],"P/yr",round(sum(r["pr"])*30.4),"S",r["so"][0],r["so"][6],"w",r["w"][0],"wd",r["wd"][0],"dr",r["dr"][6],"sd",r["sd"][0],r["ac"])
