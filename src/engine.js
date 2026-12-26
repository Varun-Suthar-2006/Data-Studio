/* ---------- engine ---------- */
export const MISSING=new Set(["","na","n/a","null","none","nan","-","?","missing","#n/a"]);
export const isMiss=v=>v===null||v===undefined||MISSING.has(String(v).trim().toLowerCase());
export function toNum(s){
  let t=String(s).trim().replace(/^(rs\.?|inr)\s*/i,"").replace(/[₹$€£,\s%]/g,"");
  if(!/^[+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?$/.test(t))return null;
  return Number(t);
}
export function toDate(s,monthFirst){
  const t=String(s).trim();let y,m,d,x;
  if(x=t.match(/^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})([T ].*)?$/)){y=+x[1];m=+x[2];d=+x[3];}
  else if(x=t.match(/^(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{4})$/)){y=+x[3];d=+x[1];m=+x[2];if(monthFirst){d=+x[2];m=+x[1];}}
  else return null;
  const z=new Date(Date.UTC(y,m-1,d));
  if(z.getUTCMonth()!==m-1||z.getUTCDate()!==d)return null;
  return z.toISOString().slice(0,10);
}
export const ADDITIVE_NOT=/price|rate|rating|age|score|percent|pct|discount|temp|year|avg|average/i;
const ID_NAME={test:n=>/(^|[_\s])(id|code|zip|pin|pincode|phone|mobile|no)($|[_\s])/i.test(n)||/[a-z](ID|Id)$/.test(n)};
export function detect(name,vals){
  const v=vals.filter(x=>!isMiss(x)).map(x=>String(x).trim());
  if(!v.length)return{type:"empty"};
  const uniq=new Set(v).size;
  if(ID_NAME.test(name)||v.filter(x=>/^0\d+$/.test(x)).length>v.length*.2)return{type:"id"};
  let mf=false;
  for(const x of v){const m=x.match(/^(\d{1,2})[-\/.](\d{1,2})[-\/.]\d{4}$/);if(m&&+m[2]>12){mf=true;break;}if(m&&+m[1]>12)break;}
  if(v.filter(x=>toDate(x,mf)).length>=v.length*.8)return{type:"date",monthFirst:mf};
  if(v.filter(x=>toNum(x)!==null).length>=v.length*.8)return{type:"number"};
  if(uniq<=Math.max(20,v.length*.3))return{type:"category"};
  return{type:"text"};
}
function quantile(s,q){const p=(s.length-1)*q,l=Math.floor(p),h=Math.ceil(p);return s[l]+(s[h]-s[l])*(p-l);}
export function stats(a){
  const s=a.filter(x=>x!==null).sort((x,y)=>x-y),n=s.length;
  if(!n)return null;
  let sum=0;for(const x of s)sum+=x;const mean=sum/n;let ss=0;for(const x of s)ss+=(x-mean)**2;
  const std=n>1?Math.sqrt(ss/(n-1)):0,q1=quantile(s,.25),q3=quantile(s,.75);
  return{n,sum,mean,std,min:s[0],q1,median:quantile(s,.5),q3,max:s[n-1],skew:std?(s.reduce((t,x)=>t+((x-mean)/std)**3,0)/n):0};
}
function mode(a){const c=new Map();let best=null,n=0;for(const x of a)if(x!==null)c.set(x,(c.get(x)||0)+1);for(const[x,k]of c)if(k>n){n=k;best=x;}return best;}
export function bounds(st,method){
  if(method.startsWith("iqr")){const r=st.q3-st.q1;return r?[st.q1-1.5*r,st.q3+1.5*r]:null;}
  if(method.startsWith("z")){return st.std?[st.mean-3*st.std,st.mean+3*st.std]:null;}
  return null;
}
export function clean(raw,cfg){
  const log=[];
  let cols=raw.cols.filter(c=>cfg.col[c.name].keep&&c.type!=="empty");
  const dropped=raw.cols.length-cols.length;if(dropped)log.push(`Removed ${dropped} empty or unticked column(s).`);
  let failed=0,cased=0;
  const maps={};
  for(const c of cols){
    if(c.type!=="category"||!cfg.unifyCase)continue;
    const groups=new Map();
    for(const r of raw.rows){const v=r[c.i];if(isMiss(v))continue;const t=String(v).trim().replace(/\s+/g," "),k=t.toLowerCase();
      if(!groups.has(k))groups.set(k,new Map());const g=groups.get(k);g.set(t,(g.get(t)||0)+1);}
    const m=new Map();for(const[k,g]of groups){/* prefer "Mumbai" over "mumbai" or "MUMBAI", then the most frequent spelling */
      const mixed=t=>t!==t.toLowerCase()&&t!==t.toUpperCase();let b="",n=0;for(const[t,ct]of g)if(!b||mixed(t)>mixed(b)||(mixed(t)===mixed(b)&&ct>n)){b=t;n=ct;}m.set(k,b);}
    maps[c.name]=m;
  }
  let rows=raw.rows.map((r,source)=>Object.assign(cols.map(c=>{
    const v=r[c.i];if(isMiss(v))return null;
    const t=String(v).trim().replace(/\s+/g," ");
    if(c.type==="number"){const n=toNum(t);if(n===null)failed++;return n;}
    if(c.type==="date"){const d=toDate(t,c.monthFirst);if(!d)failed++;return d;}
    if(maps[c.name]){const u=maps[c.name].get(t.toLowerCase());if(u!==t)cased++;return u;}
    return t;
  }),{source}));
  if(failed)log.push(`${failed} invalid number/date value(s) treated as missing.`);
  if(cased)log.push(`${cased} category value(s) unified to one spelling.`);
  let before=rows.length;rows=rows.filter(r=>r.some(v=>v!==null));
  if(before-rows.length)log.push(`Removed ${before-rows.length} blank row(s).`);
  if(cfg.dedupe){before=rows.length;const seen=new Set();rows=rows.filter(r=>{const k=JSON.stringify(r);if(seen.has(k))return false;seen.add(k);return true;});
    log.push(`Removed ${before-rows.length} duplicate row(s).`);}
  /* drop rows first, so fill values come from the rows that survive */
  cols.forEach((c,j)=>{if(cfg.col[c.name].missing!=="drop")return;const b=rows.length;rows=rows.filter(r=>r[j]!==null);if(b-rows.length)log.push(`${c.name}: dropped ${b-rows.length} row(s) with missing values.`);});
  const lim=cols.map((c,j)=>{if(c.type!=="number"||cfg.outlier==="keep")return null;const st=stats(rows.map(r=>r[j]));return st&&bounds(st,cfg.outlier);});
  cols.forEach((c,j)=>{
    const m=cfg.col[c.name].missing;if(m==="keep"||m==="drop")return;
    const gaps=rows.filter(r=>r[j]===null).length;if(!gaps)return;
    const vals=rows.map(r=>r[j]);let fill=null;
    if(m==="mean"||m==="median"){const st=stats(vals);if(st)fill=st[m];}
    else if(m==="mode")fill=mode(vals);
    else if(m==="zero")fill=0;
    else if(m==="unknown")fill="Unknown";
    if(m==="ffill"){let last=null;for(const r of rows){if(r[j]===null)r[j]=last;else last=r[j];}
      let next=null;for(let i=rows.length-1;i>=0;i--){if(rows[i][j]===null)rows[i][j]=next;else next=rows[i][j];}}
    else if(fill!==null)for(const r of rows)if(r[j]===null)r[j]=fill;
    log.push(`${c.name}: filled ${gaps} missing value(s) using ${m}.`);
  });
  if(cfg.outlier!=="keep"){
    const out=r=>lim.some((l,j)=>l&&r[j]!==null&&(r[j]<l[0]||r[j]>l[1]));
    if(cfg.outlier.endsWith("remove")){before=rows.length;rows=rows.filter(r=>!out(r));log.push(`Removed ${before-rows.length} row(s) containing outliers.`);}
    else{let n=0;for(const r of rows)lim.forEach((l,j)=>{if(l&&r[j]!==null){const v=Math.min(l[1],Math.max(l[0],r[j]));if(v!==r[j]){r[j]=v;n++;}}});log.push(`Capped ${n} outlier value(s).`);}
  }
  return{cols,rows,log};
}
export function recommend(c,vals){
  const miss=vals.filter(isMiss).length,pct=vals.length?miss/vals.length:0;
  if(!miss)return{missing:"keep",why:"No missing values."};
  if(pct>.5)return{missing:"keep",why:"Over half is missing. Consider unticking this column."};
  if(c.type==="number"){const st=stats(vals.map(v=>isMiss(v)?null:toNum(v)));
    return Math.abs(st.skew)>1?{missing:"median",why:"Skewed values, so the median is safer than the mean."}:{missing:"mean",why:"Fairly symmetric values, so the mean works."};}
  if(c.type==="category")return{missing:"mode",why:"Fill with the most common category."};
  if(c.type==="date")return pct<.05?{missing:"drop",why:"Very few dates missing, so dropping rows costs little."}:{missing:"ffill",why:"Carry the previous date forward."};
  return{missing:"keep",why:"Identifiers and free text should not be invented."};
}
function pearson(x,y){
  let n=0,sx=0,sy=0,xx=0,yy=0,xy=0;
  for(let i=0;i<x.length;i++){const a=x[i],b=y[i];if(a===null||b===null)continue;n++;sx+=a;sy+=b;xx+=a*a;yy+=b*b;xy+=a*b;}
  const d=Math.sqrt((n*xx-sx*sx)*(n*yy-sy*sy));return n>2&&d>0?(n*xy-sx*sy)/d:null;
}
export function aggregate(rows,xi,yi,agg,isDate){
  const byMonth=isDate&&new Set(rows.map(r=>r[xi])).size>45,g=new Map();
  for(const r of rows){let k=r[xi];if(k===null)continue;if(byMonth)k=k.slice(0,7);
    if(agg!=="count"&&r[yi]===null)continue;
    const e=g.get(k)||[0,0];e[0]+=agg==="count"?1:r[yi];e[1]++;g.set(k,e);}
  let out=[...g].map(([k,e])=>[k,agg==="mean"?e[0]/e[1]:e[0]]);
  out.sort(isDate?(a,b)=>a[0]<b[0]?-1:1:(a,b)=>b[1]-a[1]);
  return isDate?out:out.slice(0,12);
}
export function columns(d){const o={num:[],cat:[],date:[]};d.cols.forEach((c,j)=>{if(c.type==="number")o.num.push(j);if(c.type==="category")o.cat.push(j);if(c.type==="date")o.date.push(j);});return o;}
export function correlations(d){
  const{num}=columns(d),out=[];
  for(let a=0;a<num.length;a++)for(let b=a+1;b<num.length;b++){const r=pearson(d.rows.map(x=>x[num[a]]),d.rows.map(x=>x[num[b]]));if(r!==null)out.push({a:num[a],b:num[b],r});}
  return out.sort((p,q)=>Math.abs(q.r)-Math.abs(p.r));
}
export function suggest(d){
  const{num,cat,date}=columns(d),s=[],nm=j=>d.cols[j].name,ag=j=>ADDITIVE_NOT.test(nm(j))?"mean":"sum";
  const main=num.find(j=>/sales|revenue|amount|total|profit/i.test(nm(j)))??num.find(j=>ag(j)==="sum")??num[0];
  const add=(type,x,y,agg,title,why)=>s.push({type,x,y,agg,title,why,on:true});
  const label=a=>a==="sum"?"Total":a==="mean"?"Average":"Count";
  if(date.length){const y=main,a=y===undefined?"count":ag(y);add("line",date[0],y??date[0],a,`${label(a)} ${y===undefined?"rows":nm(y)} over time`,"A date column exists, so a line shows the trend.");}
  cat.slice(0,3).forEach((c,i)=>{const y=main,a=y===undefined||i===2?"count":ag(y),n=new Set(d.rows.map(r=>r[c])).size;
    add(n<=5&&i>0?"doughnut":"bar",c,y??c,a,`${a==="count"?"Count of rows":label(a)+" "+nm(y)} by ${nm(c)}`,n<=5&&i>0?"Few categories, so shares are easy to read.":"Bars compare categories side by side.");});
  if(main!==undefined)add("histogram",main,main,"count",`Distribution of ${nm(main)}`,"Shows spread, skew and unusual values.");
  const top=correlations(d)[0];
  if(top&&Math.abs(top.r)>=.3)add("scatter",top.a,top.b,"none",`${nm(top.b)} vs ${nm(top.a)}`,`Strongest relationship found (r = ${top.r.toFixed(2)}).`);
  return s;
}
export function pyScript(file,raw,cfg){
  const cols=raw.cols.filter(c=>cfg.col[c.name].keep&&c.type!=="empty");
  const q=v=>JSON.stringify(v),dict=f=>"{"+cols.filter(f).map(c=>`${q(c.name)}: ${q(cfg.col[c.name].missing)}`).join(", ")+"}";
  const xl=/\.xlsx?$/i.test(file),js=/\.json$/i.test(file);
  return `import re
from datetime import date
import numpy as np
import pandas as pd

${xl?`df = pd.read_excel(${q(file)}, dtype=str, keep_default_na=False)`:js?`df = pd.read_json(${q(file)}, dtype=False)`:`df = pd.read_csv(${q(file)}, dtype=str, keep_default_na=False)`}
MISSING = {${[...MISSING].map(q).join(", ")}}
NUMBERS = [${cols.filter(c=>c.type==="number").map(c=>q(c.name)).join(", ")}]
DATES = {${cols.filter(c=>c.type==="date").map(c=>`${q(c.name)}: ${c.monthFirst?"True":"False"}`).join(", ")}}  # True = month first
CATEGORIES = [${cfg.unifyCase?cols.filter(c=>c.type==="category").map(c=>q(c.name)).join(", "):""}]
FILL = ${dict(c=>cfg.col[c.name].missing!=="keep")}
df = df[[${cols.map(c=>q(c.name)).join(", ")}]].copy()

def text(v):
    if v is None or (isinstance(v, float) and np.isnan(v)):
        return None
    t = " ".join(str(v).split())
    return None if t.lower() in MISSING else t

def apply(column, fn):
    return pd.Series([fn(v) for v in column], index=column.index, dtype=object)

def number(t):
    if not isinstance(t, str):
        return np.nan
    t = re.sub(r"^(rs\\.?|inr)\\s*", "", t, flags=re.I)
    t = re.sub(r"[₹$€£,\\s%]", "", t)
    ok = re.fullmatch(r"[+-]?(\\d+(\\.\\d*)?|\\.\\d+)([eE][+-]?\\d+)?", t)
    return float(t) if ok else np.nan

def day(t, month_first):
    if not isinstance(t, str):
        return None
    iso = re.fullmatch(r"(\\d{4})[-/.](\\d{1,2})[-/.](\\d{1,2})([T ].*)?", t)
    other = re.fullmatch(r"(\\d{1,2})[-/.](\\d{1,2})[-/.](\\d{4})", t)
    if iso:
        y, m, d = int(iso[1]), int(iso[2]), int(iso[3])
    elif other:
        a, b, y = int(other[1]), int(other[2]), int(other[3])
        m, d = (a, b) if month_first else (b, a)
    else:
        return None
    try:
        return date(y, m, d).isoformat()
    except ValueError:
        return None

for c in df.columns:
    df[c] = apply(df[c], text)
def pick(s):
    counts = s.value_counts(sort=False)
    return max(counts.index, key=lambda t: (t != t.lower() and t != t.upper(), counts[t]))

for c in CATEGORIES:
    best = df[c].dropna().groupby(df[c].dropna().str.lower()).agg(pick)
    df[c] = apply(df[c], lambda v: best[v.lower()] if isinstance(v, str) else None)
for c in NUMBERS:
    df[c] = apply(df[c], number).astype(float)
for c, month_first in DATES.items():
    df[c] = apply(df[c], lambda t: day(t, month_first))

df = df.dropna(how="all")
${cfg.dedupe?"df = df.drop_duplicates()":"# duplicates kept"}
drop = [c for c, m in FILL.items() if m == "drop"]
if drop:
    df = df.dropna(subset=drop)

OUTLIER = ${q(cfg.outlier)}
limits = {}
if OUTLIER != "keep":
    for c in NUMBERS:
        s = df[c].dropna()
        if OUTLIER.startswith("iqr"):
            q1, q3 = s.quantile(0.25), s.quantile(0.75)
            if q3 > q1:
                limits[c] = (q1 - 1.5 * (q3 - q1), q3 + 1.5 * (q3 - q1))
        elif s.std() > 0:
            limits[c] = (s.mean() - 3 * s.std(), s.mean() + 3 * s.std())

for c, method in FILL.items():
    if method == "ffill":
        df[c] = df[c].ffill().bfill()
    elif method != "drop" and df[c].isna().any() and (df[c].notna().any() or method in ("zero", "unknown")):
        if method == "mean":
            value = df[c].mean()
        elif method == "median":
            value = df[c].median()
        elif method == "mode":
            value = df[c].value_counts(sort=False).idxmax()
        else:
            value = 0 if method == "zero" else "Unknown"
        df[c] = df[c].fillna(value)

if OUTLIER.endswith("remove"):
    bad = pd.Series(False, index=df.index)
    for c, (low, high) in limits.items():
        bad |= (df[c] < low) | (df[c] > high)
    df = df[~bad]
else:
    for c, (low, high) in limits.items():
        df[c] = df[c].clip(low, high)

df.to_csv("cleaned_data.csv", index=False)
print(df.shape)
print(df.describe(include="all"))
`;
}
export function sampleData(){
  let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647,pick=a=>a[Math.floor(rnd()*a.length)];
  const rows=[];
  for(let i=1;i<=240;i++){
    const units=1+Math.floor(rnd()*9),price=pick([249,499,799,1299]),d=new Date(Date.UTC(2026,0,1+Math.floor(i*1.45)));
    const p=x=>String(x).padStart(2,"0");
    let r=[`ORD${1000+i}`,`${p(d.getUTCDate())}-${p(d.getUTCMonth()+1)}-2026`,pick(["Mumbai","Pune","Palghar","Thane","Nashik"]),pick(["Electronics","Grocery","Clothing"]),String(units),String(price),String(units*price),(3+rnd()*2).toFixed(1)];
    if(i%17===0)r[2]="  "+r[2].toUpperCase()+" ";
    if(i%19===0)r[7]="N/A";
    if(i%23===0)r[5]="";
    if(i%29===0)r[3]="";
    if(i%61===0)r[6]=String(units*price*20);
    if(i%31===0)r[6]="₹"+(units*price).toLocaleString("en-IN");
    rows.push(r);if(i%37===0)rows.push(r.slice());
  }
  return[["Order ID","Order Date","City","Category","Units","Price","Sales","Rating"],...rows];
}

