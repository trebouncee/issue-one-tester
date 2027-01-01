const norm=s=>String(s||'').toLowerCase().replace(/[^a-z0-9]/g,'');
export function titleSimilarity(a,b) {
  const x=norm(a),y=norm(b);if(!x||!y)return 0;
  let prev=Array.from({length:y.length+1},(_,i)=>i);
  for(let i=1;i<=x.length;i++){
    const row=[i];
    for(let j=1;j<=y.length;j++)row[j]=Math.min(row[j-1]+1,prev[j]+1,prev[j-1]+(x[i-1]===y[j-1]?0:1));
    prev=row;
  }
  return 1-prev[y.length]/Math.max(x.length,y.length);
}
