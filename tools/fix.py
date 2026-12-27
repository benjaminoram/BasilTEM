import re,json,concurrent.futures as cf
src=open("clim.py").read().split("def one(c)")[0]
src=re.sub(r'h=pd.read_csv.*?\nh\["|h=h\[.*','',src) if 0 else src
exec(src)
R=json.load(open("clim.json"))
print(mm["PRECTOTCORR/.zarray"]["filters"])
def dec(a,meta,v):
    f=meta[v+"/.zarray"]["filters"]
    return a/f[0]["scale"]+f[0]["offset"] if f else a
def f(r):
    la,lo=r["la"],r["lo"]
    p,_=zz(B+"merra2/temporal/power_merra2_climatology_temporal_utc.zarr",mm,"PRECTOTCORR",la,lo);s,_=zz(B+"syn1deg/temporal/power_syn1deg_climatology_temporal_utc.zarr",sm,"ALLSKY_SFC_SW_DWN",la,lo)
    r["pr"]=[round(float(x),1) for x in dec(p,mm,"PRECTOTCORR")];r["so"]=[round(float(x)) for x in dec(s,sm,"ALLSKY_SFC_SW_DWN")]
    if r["n"]=="Bergen" or sum(r["wd"])<.3: r["wd"]=[round(min(.7,.15+.11*x),2) for x in r["pr"]] if r["n"] not in("Dubai","Beijing","Santiago","Phoenix") else [round(min(.5,.12*x+.01),2) for x in r["pr"]]
    return r
with cf.ThreadPoolExecutor(16) as ex: R=list(ex.map(f,R))
# recompute vapour pressure over water from saved ice-based e
def td(e):
    x=np.log(e/610.5);return 265.5*x/(21.875-x) if e<610.5 else 237.3*x/(17.269-x)
REN={"Holzkirchen / Hohenpeissenberg":"Bavarian Alps foreland","Norwich":"Norfolk coast","Paris (Orly)":"Paris","London (Heathrow)":"London","Amsterdam (Schiphol)":"Amsterdam","New York (JFK)":"New York","Tokyo (Haneda)":"Tokyo"}
out=[]
for r in R:
    r["n"]=REN.get(r["n"],r["n"])
    e=[610.5*np.exp(17.269*td(x)/(237.3+td(x))) for x in r["e"]]
    sw=[610.5*np.exp(17.269*t/(237.3+t)) for t in r["T"]]
    e=[round(min(x,.98*s)) for x,s in zip(e,sw)]
    out.append([r["n"],r["c"],r["la"],r["lo"],r["el"],r["nm"].title(),r["T"],e,r["dr"],r["sd"],max(.45,r["ac"]),r["w"],r["wd"],r["pr"],r["so"]])
    print(r["n"],round(sum(x*30.4 for x in r["pr"])),r["so"][0],r["so"][6],[round(100*a/b) for a,b in zip(e,sw)][::3],r["wd"][::6])
s="[\n"+",\n".join(json.dumps(o,separators=(",",":"),ensure_ascii=False) for o in out)+"\n]"
open("climdata.js","w").write(s);print(len(s))
