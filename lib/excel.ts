import ExcelJS from 'exceljs';
import { DateTime } from 'luxon';
import { calendar, countedStart, hours, lunchMinutes } from './forms';
import type { Registration, TeamEvent } from './types';

type Column = [string,number,('text'|'time'|'number')?];
type Value = string|number|Date;
function table(workbook:ExcelJS.Workbook, title:string, name:string, cols:Column[], rows:Value[][]) {
  const sheet = workbook.addWorksheet(name,{
    views:[{state:'frozen',ySplit:1,showGridLines:false}],
    pageSetup:{paperSize:9,fitToPage:true,fitToWidth:1,fitToHeight:0,orientation:cols.length>4?'landscape':'portrait'},
  });
  sheet.columns=cols.map(([header,width])=>({header,width}));
  sheet.pageSetup.printTitlesRow='1:1';
  sheet.headerFooter.oddHeader='&L'+title.replaceAll('&','&&')+'&R'+name;
  sheet.headerFooter.oddFooter='&LTeam C&RPage &P of &N';
  sheet.autoFilter={from:{row:1,column:1},to:{row:rows.length+1,column:cols.length}};
  const header=sheet.getRow(1);
  header.height=32;
  header.eachCell(cell=>{
    cell.font={bold:true,size:11,color:{argb:'FFFFFFFF'}};
    cell.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF171717'}};
    cell.alignment={horizontal:'left',vertical:'middle',indent:1,wrapText:true};
  });
  for(const values of rows) {
    const row=sheet.addRow(values);
    let lines=1;
    row.eachCell((cell,index)=>{
      const [,width,kind='text']=cols[index-1];
      const v=values[index-1];
      // Always write user-entered values as literal strings, including leading +, = or 0.
      cell.numFmt=kind==='time'?'yyyy-mm-dd hh:mm:ss':kind==='number'?'General':'@';
      if(typeof v==='string') {
        const n=v.split(/\r?\n/).reduce((acc,line)=>acc+Math.max(1,Math.ceil(line.replace(/[^\x00-\x7F]/gu,'xx').length/(width-4))),0);
        lines=Math.max(lines,n);
      }
      cell.font={size:11,color:{argb:'FF171717'}};
      cell.alignment={horizontal:'left',vertical:'middle',indent:1,wrapText:kind==='text',shrinkToFit:kind==='time'};
      cell.fill={type:'pattern',pattern:'solid',fgColor:{argb:row.number%2?'FFF4F4F4':'FFFFFFFF'}};
    });
    row.height=Math.min(400,10+16*lines);
  }
}

export async function buildWorkbook(event: TeamEvent, registrations: Registration[]): Promise<Uint8Array<ArrayBuffer>> {
  const workbook=new ExcelJS.Workbook();
  const schedule=event.form?.schedule;
  const questions=event.form?.fields??[];
  const standard=!event.form || event.form.kind==='event';
  const title=standard?'Guest list':'Responses';
  workbook.creator='Apex Building - Team C';
  workbook.title=event.title+' · '+title;
  const timeLabel=(standard?'Registered at':'Submitted at')+' ('+event.timeZone+')';
  const identity:Column[]=[['Name',26],['Mobile',34]];
  const cols:Column[]=[...identity,[timeLabel,Math.max(34,timeLabel.length+13),'time'],['Note',46]];
  if(schedule) cols.push(['Available days',22,'number'],['Available hours',22,'number'],['Dates',46]);
  for(const q of questions) cols.push([q.label,36]);
  const responses=registrations.map(p=>{
    const wallTime=DateTime.fromISO(p.createdAt,{zone:event.timeZone}).toUTC(0,{keepLocalTime:true}).toJSDate();
    const row:Value[]=[p.name,p.phone,wallTime,p.note??''];
    const days=p.response?.days??[];
    if(schedule) row.push(days.length,hours(days,schedule),p.response?.unavailable?'Unavailable throughout':days.map(d=>d.date).join(', '));
    for (const q of questions) {
      const answer = p.response?.answers?.[q.id];
      row.push(Array.isArray(answer) ? answer.join(" / ") : answer ?? "");
    }
    return row;
  });
  table(workbook,event.title,title,cols,responses);
  if(schedule){
    const days=registrations.flatMap(p=>(p.response?.days??[]).map(d=>({p,d}))).sort((a,b)=>a.d.date.localeCompare(b.d.date));
    const dateCol:Column=['Date',18];
    const hCol:Column=['Available hours',22,'number'];
    const adjustments:Column[]=schedule.teamCHours ? [['Counted from',18],['Lunch (min)',18,'number']] : [];
    table(workbook,event.title,'Daily details',
      [dateCol,...identity,['From',14],['To',14],hCol,['Locations',45],['Note',36],...adjustments],
      days.map(({p,d})=>[d.date,p.name,p.phone,d.start,d.end,hours([d],schedule),d.sites.join(' / '),p.note,
        ...(schedule.teamCHours ? [countedStart(d,schedule),lunchMinutes(d,schedule)] : [])]));
    const totals=calendar(schedule.from,schedule.to).map(date=>{
      const daily=days.filter(({d})=>d.date===date).map(({d})=>d);
      return [date,daily.length,hours(daily,schedule),...schedule.sites.map(site=>daily.filter(d=>d.sites.includes(site)).length)];
    });
    table(workbook,event.title,'Daily totals',
      [dateCol,['People available',23,'number'],hCol,...schedule.sites.map((site):Column=>
        [site+' (eligible)',30,'number'])],totals);
  }
  return new Uint8Array(await workbook.xlsx.writeBuffer());
}
