// The site header should not have to load the configurator or retail clients.
export const modes = ['blinds','lighting','movie','cleaning','camera','voice','bedside','air','lock','doorbell'] as const;
export const rooms = ['living','bedroom','entry','office'] as const;
export const roomsKey=(space:string)=>'flowhome:rooms:v1:'+space;

// Legacy rows had no task identifier and allowed one record per room. Keep
// the first such record exactly as before. On save all rows are normalized
// together and explicitly marked as task plans, in the original namespace.
export function roomRecords(space:string):unknown[]{
  try {
    const rows=JSON.parse(localStorage.getItem(roomsKey(space))||'[]');
    if(!Array.isArray(rows))return [];
    return rooms.flatMap(room=>{
      const tasks=new Map<string,unknown>();
      for(const row of rows) {
        if(row?.room!==room || !modes.includes(row.mode) || tasks.has(row.mode))continue;
        if(row.planVersion==null && !tasks.size)return [row];
        if(row.planVersion===2)tasks.set(row.mode,row);
        if(tasks.size===modes.length)break;
      }
      return [...tasks.values()];
    });
  }catch{return [];}
}
