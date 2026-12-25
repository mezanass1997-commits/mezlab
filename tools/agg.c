// ticks Exness (CSV sur l'entrée) -> bougies 1 minute binaires : minute(int32) o h l c (double, bid) n(uint32) spread moyen (float)
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <stdint.h>
static char buf[1<<22];
typedef struct { int32_t t; double o,h,l,c; uint32_t n; float s; } __attribute__((packed)) Bar;
static long days(int y,int m,int d){ y-=m<=2; long era=(y>=0?y:y-399)/400; unsigned yoe=y-era*400, doy=(153*(m+(m>2?-3:9))+2)/5+d-1, doe=yoe*365+yoe/4-yoe/100+doy; return era*146097+(long)doe-719468; }
static const double P10[]={1,1e1,1e2,1e3,1e4,1e5,1e6,1e7,1e8,1e9};
static double num(char**p){ char*q=*p; long long v=0; int k=-1; while((*q>='0'&&*q<='9')||*q=='.'){ if(*q=='.')k=0; else if(k<8){ v=v*10+*q-'0'; if(k>=0)k++; } q++; } *p=q; return k>0? v/P10[k] : (double)v; }
int main(void){ size_t have=0,got; Bar b; memset(&b,0,sizeof b); b.t=-1; double ss=0; char dkey[11]={0}; long dd=0; long bad=0,rows=0; int32_t last=-1;
 while((got=fread(buf+have,1,sizeof buf-have,stdin))>0){ size_t n=have+got; char*p=buf,*end=buf+n; 
  while(1){ char*nl=memchr(p,'\n',end-p); if(!nl)break; char*q=p; p=nl+1; int c=0; while(q<nl&&c<2){ if(*q==',')c++; q++; } if(q>=nl)continue; if(*q=='"')q++; if(*q<'0'||*q>'9')continue;
   if(memcmp(q,dkey,10)){ memcpy(dkey,q,10); dd=days(atoi(q),atoi(q+5),atoi(q+8)); }
   int32_t t=(int32_t)(dd*1440+((q[11]-'0')*10+q[12]-'0')*60+(q[14]-'0')*10+q[15]-'0'); q=memchr(q,',',nl-q); if(!q)continue; q++; double bid=num(&q); if(*q!=',')continue; q++; double ask=num(&q); rows++; if(!(bid>0)||!(ask>=bid)){bad++;continue;}
   if(t<last){bad++;continue;} last=t;
   if(t!=b.t){ if(b.t>=0){ b.s=ss/b.n; fwrite(&b,sizeof b,1,stdout);} b.t=t; b.o=b.h=b.l=b.c=bid; b.n=0; ss=0; } if(bid>b.h)b.h=bid; if(bid<b.l)b.l=bid; b.c=bid; b.n++; ss+=ask-bid; }
  have=end-p; memmove(buf,p,have); if(have==sizeof buf)have=0; }
 if(b.t>=0){ b.s=ss/b.n; fwrite(&b,sizeof b,1,stdout);} fprintf(stderr,"%ld %ld\n",rows,bad); return 0; }
