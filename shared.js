export function sharedTotals(state,month,asOf=new Date().toISOString().slice(0,10)){
 const names=['Łukasz','Żona'],paid=[0,0],income=[0,0],entries=[];
 names.forEach((name,i)=>{for(const c of state.profiles[name].cycles){
  if(c.start.startsWith(month)&&c.start<=asOf)income[i]+=c.salary;
  for(const x of c.incomes||[])if(x.date.startsWith(month)&&x.date<=asOf)income[i]+=x.amount;
  for(const x of [...c.expenses,...c.bills.filter(b=>b.paid)]){
   const day=x.paidOn||x.date;
   if(x.shared===true&&day.startsWith(month)&&day<=asOf){paid[i]+=x.amount;entries.push({...x,payer:name,day})}
  }
 }});
 const total=paid[0]+paid[1],method=state.household?.method||'equal';
 const share=method==='income'?(income[0]+income[1]?income[0]/(income[0]+income[1]):null):method==='custom'?(state.household?.share??50)/100:.5;
 const target=share===null?null:Math.round(total*share);
 return {paid,income,total,method,share,target,settlement:target===null?null:paid[0]-target,entries:entries.sort((a,b)=>b.day.localeCompare(a.day))};
}
