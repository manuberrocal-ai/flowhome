// FLOWHOME local-only CJ client. Compile with Windows .NET Framework csc.exe.
// No command accepts, prints or exports a secret. Only the CJ token is usable by this client.
using System;
using System.IO;
using System.Linq;
using System.Net;
using System.Net.Http;
using System.Net.Http.Headers;
using System.Runtime.InteropServices;
using System.Security;
using System.Text;
using System.Text.RegularExpressions;
using System.Web.Script.Serialization;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;
using System.Xml;
using System.Xml.Linq;

internal static class FlowHomeCJ {
    const string Key = "FlowHome.CJ.Api.v1";
    const string Advertiser = "5661292";
    const string Lookup = "https://advertiser-lookup.api.cj.com/v2/advertiser-lookup";
    const string Catalog = "https://ads.api.cj.com/query";
    const string Links = "https://link-search.api.cj.com/v2/link-search";
    const uint Generic = 1, ThisUserOnThisPC = 2;
    [StructLayout(LayoutKind.Sequential, CharSet=CharSet.Unicode)]
    struct Credential {
        public uint flags, type;
        public string target, comment;
        public System.Runtime.InteropServices.ComTypes.FILETIME time;
        public uint size;
        public IntPtr blob;
        public uint persistence, count;
        public IntPtr attributes;
        public string alias, username;
    }
    [DllImport("advapi32.dll", CharSet=CharSet.Unicode, SetLastError=true)]
    static extern bool CredWriteW(ref Credential c, uint flags);
    [DllImport("advapi32.dll", CharSet=CharSet.Unicode, SetLastError=true)]
    static extern bool CredReadW(string name, uint type, uint flags, out IntPtr c);
    [DllImport("advapi32.dll")] static extern void CredFree(IntPtr c);
    [DllImport("advapi32.dll", CharSet=CharSet.Unicode, SetLastError=true)]
    static extern bool CredDeleteW(string name, uint type, uint flags);

    // The only other target is a disposable, random self-test entry owned by this process.
    static readonly string TestKey = Key + ".check." + Guid.NewGuid().ToString("N");
    static readonly JavaScriptSerializer Json = new JavaScriptSerializer { MaxJsonLength = 2100000 };
    static byte[] Read(bool testing) {
        IntPtr handle;
        if(!CredReadW(testing ? TestKey : Key, Generic, 0, out handle)) {
            if(Marshal.GetLastWin32Error()==1168) return null;
            throw new InvalidOperationException();
        }
        try {
            Credential c=(Credential)Marshal.PtrToStructure(handle,typeof(Credential));
            if(c.persistence!=ThisUserOnThisPC || c.size<16 || c.size>2560 || c.username!="FLOWHOME-API") throw new InvalidOperationException();
            byte[] bytes=new byte[c.size];
            Marshal.Copy(c.blob,bytes,0,bytes.Length);
            for(int n=0;n<c.size;n++) Marshal.WriteByte(c.blob,n,0);
            return bytes;
        } finally {CredFree(handle);}
    }
    static bool Present() {
        var data=Read(false);
        if(data==null)return false;
        Array.Clear(data,0,data.Length);
        return true;
    }
    static void Save(SecureString value,bool testing) {
        if(value.Length<16 || value.Length>2560 || (!testing && Present())) throw new InvalidOperationException();
        var chars=Marshal.SecureStringToGlobalAllocUnicode(value);
        var ptr=Marshal.AllocHGlobal(value.Length);
        try {
            for(int i=0;i<value.Length;i++) {
                short ch=Marshal.ReadInt16(chars,2*i);
                if(ch<=32 || ch>126) throw new ArgumentException();
                Marshal.WriteByte(ptr,i,(byte)ch);
            }
            var c=new Credential{target=testing?TestKey:Key,type=Generic,username="FLOWHOME-API",
                comment="FlowHome - CJ API (SwitchBot)",blob=ptr,size=(uint)value.Length,persistence=ThisUserOnThisPC};
            if(!CredWriteW(ref c,0))throw new InvalidOperationException();
            var saved=Read(testing);
            try {
                if(saved==null || saved.Length!=value.Length)throw new InvalidOperationException();
                for(int k=0;k<saved.Length;k++)if(saved[k]!=Marshal.ReadByte(ptr,k))throw new InvalidOperationException();
            } finally {if(saved!=null) Array.Clear(saved,0,saved.Length);}
        } finally {
            Marshal.ZeroFreeGlobalAllocUnicode(chars);
            for(int i=0;i<value.Length;i++)Marshal.WriteByte(ptr,i,0);
            Marshal.FreeHGlobal(ptr);
        }
    }
    static void Test() {
        try {
            using(var temp=new SecureString()){
                foreach(char c in Guid.NewGuid().ToString("N"))temp.AppendChar(c);
                Save(temp,true);
            }
        } finally {CredDeleteW(TestKey,Generic,0);}
        if(Read(true)!=null)throw new InvalidOperationException();
    }
    static int Enroll(bool test) {
        if(!test && Present())return 3;
        var w=new Window{Title=test?"FLOWHOME · Prueba local":"FLOWHOME · CJ API", Width=505, Height=325,
            WindowStartupLocation=WindowStartupLocation.CenterScreen, ResizeMode=ResizeMode.NoResize,Background=Brushes.White};
        var s=new StackPanel{Margin=new Thickness(23)};
        var input=new PasswordBox{MaxLength=2560,FontSize=15,Padding=new Thickness(7),Height=40};
        System.Windows.Automation.AutomationProperties.SetName(input,"Token personal de CJ");
        var note=new TextBlock{Text="Solo el token nuevo de developers.cj.com. No ingreses tu contraseña.",TextWrapping=TextWrapping.Wrap,FontSize=14,Margin=new Thickness(0,0,0,12)};
        var title=new TextBlock{Text=test?"Prueba local sin credenciales":"Guardar token de CJ en Windows",FontWeight=FontWeights.Bold,FontSize=21,Foreground=Brushes.MidnightBlue,Margin=new Thickness(0,0,0,7)};
        var sub=new TextBlock{Text="Administrador de credenciales · Solo tu usuario de esta PC",Margin=new Thickness(0,0,0,16),Foreground=Brushes.DarkSlateGray};
        var b=new Button{Content=test?"Probar y borrar":"Guardar en Windows",IsDefault=true,Height=40,Margin=new Thickness(0,16,0,5),Background=Brushes.Teal,Foreground=Brushes.White,FontSize=15};
        var err=new TextBlock{TextWrapping=TextWrapping.Wrap,Foreground=Brushes.DarkRed};
        b.Click+=delegate{
            try {using(var v=input.SecurePassword){Save(v,test);}input.Clear(); w.DialogResult=true;}
            catch {err.Text="No se guardó. Comprobá el valor y si ya existe una entrada.";}
            finally {if(test) CredDeleteW(TestKey,Generic,0);}
        };
        foreach(var element in new UIElement[]{title,sub,note,input,b,err})s.Children.Add(element);
        w.Content=s;w.ContentRendered+=delegate{input.Focus();};return w.ShowDialog()==true?0:1;
    }
    static void Print(object summary) {Console.WriteLine(Json.Serialize(summary));}
    static bool Id(string v){return Regex.IsMatch(v,@"\A[1-9][0-9]{0,17}\z");}
    static string Fetch(HttpClient http,string uri,string query) {
        using(var req=new HttpRequestMessage(query==null?HttpMethod.Get:HttpMethod.Post,uri)){
            if(query!=null)req.Content=new StringContent(Json.Serialize(new {query=query}),Encoding.UTF8,"application/json");
            req.Headers.Accept.Add(new MediaTypeWithQualityHeaderValue(query==null?"application/xml":"application/json"));
            using(var res=http.SendAsync(req).GetAwaiter().GetResult()){
                if(!res.IsSuccessStatusCode){Print(new {status="http_error",code=(int)res.StatusCode});return null;}
                return res.Content.ReadAsStringAsync().GetAwaiter().GetResult();
            }
        }
    }
    static int Query(string cid,string op,int offset,string extra=null) {
        var token=Read(false);
        if(token==null){Print(new{status="credentials_required"});return 0;}
        try {
            ServicePointManager.SecurityProtocol=SecurityProtocolType.Tls12;
            using(var http=new HttpClient(new HttpClientHandler{AllowAutoRedirect=false,UseCookies=false,UseDefaultCredentials=false})){
                http.Timeout=TimeSpan.FromSeconds(18);http.MaxResponseContentBufferSize=2000000;
                http.DefaultRequestHeaders.Authorization=new AuthenticationHeaderValue("Bearer",Encoding.ASCII.GetString(token));
                if(op=="--product-links"){
                    var response=Fetch(http,Links+"?website-id="+cid+"&advertiser-ids="+Advertiser+
                        "&allow-deep-linking=true&link-type=text%20link&records-per-page=100",null);
                    if(response==null)return 0;
                    if(response.Contains(Encoding.ASCII.GetString(token)))throw new InvalidOperationException();
                    var settings=new XmlReaderSettings{DtdProcessing=DtdProcessing.Prohibit,XmlResolver=null,MaxCharactersInDocument=2000000};
                    using(var reader=XmlReader.Create(new StringReader(response),settings)){
                        var group=XDocument.Load(reader).Element("cj-api").Element("links");
                        var rows=group.Descendants("link").Where(x=>x.Element("advertiser-id")!=null).Select(x=>{
                            var html=x.Element("link-code-html");
                            var a=html==null?null:html.Element("a");
                            var href=a==null?Regex.Match((string)html??"", @"<a\s+[^>]*?\bhref=""([^""]+)""", RegexOptions.IgnoreCase).Groups[1].Value:(string)a.Attribute("href");
                            return new {advertiser=(string)x.Element("advertiser-id"),relationship=(string)x.Element("relationship-status"),
                                deep=(string)x.Element("allow-deep-linking"),linkType=(string)x.Element("link-type"),
                                adId=(string)x.Element("link-id"),name=(string)x.Element("link-name"),click=href,
                                destination=(string)x.Element("destination"),countries=(string)x.Element("targeted-countries"),
                                promotion=(string)x.Element("promotion-type"),start=(string)x.Element("promotion-start-date"),
                                end=(string)x.Element("promotion-end-date"),coupon=(string)x.Element("coupon-code")};
                        }).ToArray();
                        Print(new{status="links",total=(int)group.Attribute("total-matched"),returned=(int)group.Attribute("records-returned"),rows=rows});
                        return 0;
                    }
                }
                if(op=="--relationship"){
                    var response=Fetch(http,Lookup+"?requestor-cid="+cid+"&advertiser-ids="+Advertiser,null);
                    if(response==null)return 0;
                    var settings=new XmlReaderSettings{DtdProcessing=DtdProcessing.Prohibit,XmlResolver=null,MaxCharactersInDocument=1000000};
                    using(var reader=XmlReader.Create(new StringReader(response),settings)){
                        var a=XDocument.Load(reader).Element("cj-api").Element("advertisers").Elements("advertiser").SingleOrDefault();
                        if(a==null || (string)a.Element("advertiser-id")!=Advertiser){Print(new{status="unknown"});return 0;}
                        bool joined=String.Equals((string)a.Element("relationship-status"),"joined",StringComparison.OrdinalIgnoreCase);
                        bool active=String.Equals((string)a.Element("account-status"),"active",StringComparison.OrdinalIgnoreCase);
                        Print(new{status=joined&&active?"joined":"not_confirmed"});return 0;
                    }
                }
                var endpoint=Catalog;
                var kind="products";
                string query;
                if(op=="--terms"){
                    endpoint="https://programs.api.cj.com/query";kind="terms";
                    query="{publisher{contracts(publisherId:\""+cid+"\",limit:100,filters:{advertiserId:\""+Advertiser+"\"})"+
                      "{totalCount count resultList{startTime endTime status advertiserId programTerms{id actionTerms{actionTracker{id type} referralPeriod "+
                      "performanceIncentives{currency} commissions{rank situation{id} itemList{id} promotionalProperties{id} isViewThrough rate{type value currency}}}}}}}}";
                }else if(op=="--items"){
                    endpoint="https://graph.cj.com/publishers";kind="list";
                    query="{itemList(itemListId:\""+cid+"\"){id items(pageSize:100"+(extra==null?"":",page:"+Json.Serialize(extra))+"){nextPage records{sku}}}}";
                }else if(op=="--sales"){
                    endpoint="https://commissions.api.cj.com/query";kind="sales";
                    query="{publisherCommissions(forPublishers:[\""+cid+"\"],advertiserIds:[\""+Advertiser+"\"],"+extra+
                      "){count payloadComplete maxCommissionId records{commissionId originalActionId original publisherId advertiserId websiteId aid shopperId "+
                      "clickDate eventDate postingDate actionStatus actionType pubCommissionAmountUsd items{sku quantity}}}}";
                }else{
                    var detail=op=="--catalog"?"adId condition gtin expirationDate salePrice{amount currency} salePriceEffectiveDateStart salePriceEffectiveDateEnd link linkCode(pid:\""+extra+"\"){clickUrl} ":"";
                    query="{shoppingProducts(companyId:\""+cid+"\",partnerIds:[\""+Advertiser+"\"],partnerStatus:JOINED,currency:\"USD\",includeDeletedProducts:false,limit:100,offset:"+offset+")"+
                        "{count totalCount resultList{advertiserId id title brand "+detail+"targetCountry availability isDeleted lastUpdated price{amount currency}}}}";
                }
                var body=Fetch(http,endpoint,query);
                if(body==null)return 0;
                if(body.Contains(Encoding.ASCII.GetString(token)))throw new InvalidOperationException();
                var obj=Json.DeserializeObject(body) as System.Collections.Generic.Dictionary<string,object>;
                if(obj==null||obj.ContainsKey("errors")||!obj.ContainsKey("data")){Print(new{status="query_error"});return 0;}
                Print(new{status=kind,data=obj["data"]});return 0;
            }
        } finally {Array.Clear(token,0,token.Length);}
    }
    [STAThread] static int Main(string[] args) {
        try{
            if(args.Length==1 && args[0]=="--self-test"){Test();Print(new{check=true});return 0;}
            if(args.Length==1 && args[0]=="--status"){Print(new{stored=Present()});return 0;}
            if(args.Length==1 && (args[0]=="--save-api"||args[0]=="--test-input"))return Enroll(args[0]=="--test-input");
            if(args.Length==2 && args[0]=="--relationship" && Id(args[1]))return Query(args[1],args[0],1);
            if(args.Length==2 && args[0]=="--product-links" && Id(args[1]))return Query(args[1],args[0],0);
            int page;
            if(args.Length==2 && args[0]=="--terms" && Id(args[1]))return Query(args[1],args[0],0);
            if((args.Length==2||args.Length==3) && args[0]=="--items" && (args[1]=="56180"||args[1]=="60802") &&
                (args.Length==2||Regex.IsMatch(args[2],@"\A[A-Za-z0-9+/=._-]{1,1500}\z")))
                return Query(args[1],args[0],0,args.Length==3?args[2]:null);
            if(args.Length==4 && args[0]=="--catalog" && Id(args[1]) && Id(args[2]) && Int32.TryParse(args[3],out page) && page>=1 && page<=10)
                return Query(args[1],args[0],100*(page-1),args[2]);
            if((args.Length==4||args.Length==5) && args[0]=="--sales" && Id(args[1]) &&
               Regex.IsMatch(args[2],@"\A20\d\d-\d\d-\d\dT\d\d:\d\d:\d\dZ\z") &&
               Regex.IsMatch(args[3],@"\A20\d\d-\d\d-\d\dT\d\d:\d\d:\d\dZ\z") && (args.Length==4||Id(args[4])))
                return Query(args[1],args[0],0,"sincePostingDate:\""+args[2]+"\",beforePostingDate:\""+args[3]+"\""+
                    (args.Length==5?",sinceCommissionId:\""+args[4]+"\"":""));
            if(args.Length==3 && args[0]=="--products" && Id(args[1]) && Int32.TryParse(args[2],out page) && page>=1 && page<=10)
                return Query(args[1],args[0],100*(page-1));
            return 2;
        }catch{Print(new{status="client_error"});return 1;}
    }
}
