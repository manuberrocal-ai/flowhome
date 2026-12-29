// The site header should not have to load the configurator or retail clients.
export const modes = ['blinds','lighting','movie','cleaning','camera','voice','bedside','air','lock','doorbell'] as const;
export const rooms = ['living','bedroom','entry','office'] as const;
export const roomsKey=(space:string)=>'flowhome:rooms:v1:'+space;

// Count at most one recognized plan per room, using the same records that
// the saved list will hydrate. Treat each browser namespace independently.
export function roomRecords(space:string):unknown[]{
  try {
    const rows=JSON.parse(localStorage.getItem(roomsKey(space))||'[]');
    if(!Array.isArray(rows))return [];
    return rooms.flatMap(room=>{
      const found=rows.find(x=>x?.room===room && modes.includes(x.mode));
      return found?[found]:[];
    });
  }catch{return [];}
}
