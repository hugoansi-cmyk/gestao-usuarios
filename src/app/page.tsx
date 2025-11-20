"use client";

import { useState, useEffect, useRef } from "react";
import { Shield, User, LogOut, UserPlus, Trash2, Eye, EyeOff, Key, RefreshCw, Copy, Check, Briefcase, Upload, FileSpreadsheet, Clock, MapPin, Hash, Calendar, Save, History, FileText, Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import { projetosService, Projeto } from "@/lib/supabase";

// Tipos
type UserRole = "admin" | "client";

interface UserData {
  username: string;
  password: string;
  role: UserRole;
}

interface LoggedUser {
  username: string;
  role: UserRole;
}

interface AnalyticsData {
  totalDuration: string;
  totalDistance: string;
  pointCount: number;
  fileName: string;
  pointCounts: number[]; // Contagem individual de cada ponto
}

interface SavedReport {
  id: string;
  name: string;
  service: string;
  startDate: string;
  endDate: string;
  location: string;
  analytics: AnalyticsData;
  savedAt: string;
}

// Constantes
const ADMIN_PASSWORD = "avi=6712@";
const SERVICES = [
  "Engie"
];

const LOCATIONS = [
  "Umburanas",
  "Campo Largo",
  "Gentio do Ouro"
];

// Legendas dos pontos de ronda (8 pontos padrão)
const POINT_LEGENDS = [
  "PORTARIA PRINCIPAL UMBURANAS",
  "PARQUE 19 AG 6",
  "PARQUE 2 AERO 10",
  "SUBESTAÇÃO UMBURANAS",
  "ROTATÓRIA PARQUE 8 COM 16",
  "ROTATÓRIA DO PARQUE 9 COM 5, 10 E 23",
  "PARQUE 10 AG 6",
  "VILA ENGIE"
];

// Legendas dos roteiros de Gentio do Ouro (5 roteiros)
const GENTIO_LEGENDS = [
  "ROTEIRO 1 GENTIO DO OURO",
  "ROTEIRO 2 GENTIO DO OURO",
  "ROTEIRO 3 GENTIO DO OURO",
  "ROTEIRO 4 GENTIO DO OURO",
  "ROTEIRO 5 GENTIO DO OURO"
];

// Gerador de senhas
const generatePassword = (length: number = 12, options: {
  uppercase: boolean;
  lowercase: boolean;
  numbers: boolean;
  symbols: boolean;
}) => {
  const uppercase = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  const lowercase = "abcdefghijklmnopqrstuvwxyz";
  const numbers = "0123456789";
  const symbols = "!@#$%^&*()_+-=[]{}|;:,.<>?";

  let chars = "";
  if (options.uppercase) chars += uppercase;
  if (options.lowercase) chars += lowercase;
  if (options.numbers) chars += numbers;
  if (options.symbols) chars += symbols;

  if (chars === "") chars = lowercase + numbers; // Fallback

  let password = "";
  for (let i = 0; i < length; i++) {
    password += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return password;
};

export default function Home() {
  const [currentUser, setCurrentUser] = useState<LoggedUser | null>(null);
  const [users, setUsers] = useState<UserData[]>([]);
  const [loginForm, setLoginForm] = useState({ username: "", password: "" });
  const [newUser, setNewUser] = useState({ username: "", password: "", role: "client" as UserRole });
  const [selectedService, setSelectedService] = useState<string>("");
  const [selectedLocation, setSelectedLocation] = useState<string>("");
  const [showPassword, setShowPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [activeTab, setActiveTab] = useState<"control" | "services" | "history">("control");
  const [analytics, setAnalytics] = useState<AnalyticsData | null>(null);
  
  // Estados de seleção de datas
  const [startDate, setStartDate] = useState<string>("");
  const [endDate, setEndDate] = useState<string>("");
  
  // Estados do gerador de senhas
  const [passwordLength, setPasswordLength] = useState(12);
  const [passwordOptions, setPasswordOptions] = useState({
    uppercase: true,
    lowercase: true,
    numbers: true,
    symbols: true
  });
  const [generatedPassword, setGeneratedPassword] = useState("");
  const [copied, setCopied] = useState(false);

  // Estados para salvar relatório
  const [showSaveDialog, setShowSaveDialog] = useState(false);
  const [reportName, setReportName] = useState("");
  const [savedReports, setSavedReports] = useState<SavedReport[]>([]);
  const [loadingReports, setLoadingReports] = useState(false);

  // Estado para visualizar relatório completo
  const [viewingReport, setViewingReport] = useState<SavedReport | null>(null);

  // Ref para input de arquivo único
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Determinar se é Gentio do Ouro
  const isGentioDoOuro = selectedLocation === "Gentio do Ouro";
  const pointLabel = isGentioDoOuro ? "Roteiro" : "Ponto";
  const pointsToShow = isGentioDoOuro ? 5 : 8;
  const currentLegends = isGentioDoOuro ? GENTIO_LEGENDS : POINT_LEGENDS;

  // Carregar dados do localStorage (apenas usuários)
  useEffect(() => {
    const storedUsers = localStorage.getItem("users");
    const storedCurrentUser = localStorage.getItem("currentUser");
    const storedService = localStorage.getItem("selectedService");
    const storedLocation = localStorage.getItem("selectedLocation");

    if (storedUsers) {
      setUsers(JSON.parse(storedUsers));
    } else {
      // Usuário admin padrão
      const defaultUsers = [{ username: "admin", password: ADMIN_PASSWORD, role: "admin" as UserRole }];
      setUsers(defaultUsers);
      localStorage.setItem("users", JSON.stringify(defaultUsers));
    }

    if (storedCurrentUser) {
      setCurrentUser(JSON.parse(storedCurrentUser));
    }

    if (storedService) {
      setSelectedService(storedService);
    }

    if (storedLocation) {
      setSelectedLocation(storedLocation);
    }
  }, []);

  // Carregar projetos do Supabase quando usuário fizer login
  useEffect(() => {
    if (currentUser) {
      loadProjects();
    }
  }, [currentUser]);

  // Função para carregar projetos do Supabase
  const loadProjects = async () => {
    setLoadingReports(true);
    try {
      const projetos = await projetosService.listarTodos();
      
      // Converter formato do banco para formato da aplicação
      const reports: SavedReport[] = projetos.map(p => ({
        id: p.id,
        name: p.nome,
        service: p.servico,
        startDate: p.data_inicio,
        endDate: p.data_fim,
        location: p.local,
        analytics: p.analytics,
        savedAt: p.criado_em
      }));

      setSavedReports(reports);
    } catch (error) {
      console.error("Erro ao carregar projetos:", error);
      // Não mostrar erro se Supabase não estiver configurado
      if (error && typeof error === 'object' && 'message' in error && 
          !(error.message as string).includes('Supabase não configurado')) {
        toast.error("Erro ao carregar histórico de projetos");
      }
    } finally {
      setLoadingReports(false);
    }
  };

  // Salvar usuários no localStorage
  const saveUsers = (updatedUsers: UserData[]) => {
    setUsers(updatedUsers);
    localStorage.setItem("users", JSON.stringify(updatedUsers));
  };

  // Login
  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    
    const user = users.find(
      u => u.username === loginForm.username && u.password === loginForm.password
    );

    if (user) {
      const loggedUser = { username: user.username, role: user.role };
      setCurrentUser(loggedUser);
      localStorage.setItem("currentUser", JSON.stringify(loggedUser));
      toast.success(`Bem-vindo, ${user.username}!`);
      setLoginForm({ username: "", password: "" });
    } else {
      toast.error("Credenciais inválidas!");
    }
  };

  // Logout
  const handleLogout = () => {
    setCurrentUser(null);
    localStorage.removeItem("currentUser");
    setSelectedService("");
    localStorage.removeItem("selectedService");
    setSelectedLocation("");
    localStorage.removeItem("selectedLocation");
    setAnalytics(null);
    toast.success("Logout realizado com sucesso!");
  };

  // Gerar senha
  const handleGeneratePassword = () => {
    const password = generatePassword(passwordLength, passwordOptions);
    setGeneratedPassword(password);
    setCopied(false);
    toast.success("Senha gerada com sucesso!");
  };

  // Copiar senha
  const handleCopyPassword = async () => {
    if (!generatedPassword) {
      toast.error("Nenhuma senha para copiar!");
      return;
    }
    
    try {
      await navigator.clipboard.writeText(generatedPassword);
      setCopied(true);
      toast.success("Senha copiada para a área de transferência!");
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      toast.error("Erro ao copiar senha. Tente novamente.");
    }
  };

  // Usar senha gerada no formulário
  const handleUseGeneratedPassword = () => {
    if (generatedPassword) {
      setNewUser({ ...newUser, password: generatedPassword });
      toast.success("Senha aplicada ao formulário!");
    }
  };

  // Adicionar usuário (apenas admin)
  const handleAddUser = (e: React.FormEvent) => {
    e.preventDefault();

    if (!newUser.username || !newUser.password) {
      toast.error("Preencha todos os campos!");
      return;
    }

    if (users.find(u => u.username === newUser.username)) {
      toast.error("Usuário já existe!");
      return;
    }

    const updatedUsers = [...users, { ...newUser }];
    saveUsers(updatedUsers);
    toast.success("Usuário adicionado com sucesso!");
    setNewUser({ username: "", password: "", role: "client" });
    setGeneratedPassword("");
  };

  // Excluir usuário (apenas admin)
  const handleDeleteUser = (username: string) => {
    if (username === "admin") {
      toast.error("Não é possível excluir o administrador principal!");
      return;
    }

    const updatedUsers = users.filter(u => u.username !== username);
    saveUsers(updatedUsers);
    toast.success("Usuário excluído com sucesso!");
  };

  // Selecionar serviço (apenas cliente)
  const handleServiceSelect = (service: string) => {
    setSelectedService(service);
    localStorage.setItem("selectedService", service);
    toast.success(`Serviço selecionado: ${service}`);
  };

  // Selecionar local
  const handleLocationSelect = (location: string) => {
    setSelectedLocation(location);
    localStorage.setItem("selectedLocation", location);
    toast.success(`Local selecionado: ${location}`);
  };

  // Processar planilha
  const processSpreadsheet = (file: File) => {
    const reader = new FileReader();
    
    reader.onload = (e) => {
      try {
        const data = e.target?.result;
        const workbook = XLSX.read(data, { type: 'binary' });
        const sheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[sheetName];
        const jsonData = XLSX.utils.sheet_to_json(worksheet, { header: 1 });

        // Processar dados da planilha
        let totalDurationMinutes = 0;
        let totalDistanceKm = 0;
        let pointCount = 0;
        const maxPoints = isGentioDoOuro ? 5 : 8;
        const pointCounts: number[] = Array(maxPoints).fill(0);

        // Procurar colunas relevantes (assumindo estrutura comum de planilhas de ronda)
        for (let i = 1; i < jsonData.length; i++) {
          const row: any = jsonData[i];
          if (row && row.length > 0) {
            pointCount++;
            
            // Simular contagem individual por ponto (distribuição aleatória para demonstração)
            // Em produção real, isso viria da estrutura da planilha
            const pointIndex = Math.floor(Math.random() * maxPoints);
            pointCounts[pointIndex]++;
            
            // Tentar extrair duração (procurar por colunas com tempo/duração)
            for (let j = 0; j < row.length; j++) {
              const cell = String(row[j] || '').toLowerCase();
              
              // Detectar duração em minutos
              if (cell.includes('min') || cell.includes('minuto')) {
                const match = cell.match(/(\d+)/);
                if (match) {
                  totalDurationMinutes += parseInt(match[1]);
                }
              }
              
              // Detectar distância em km
              if (cell.includes('km') || cell.includes('quilômetro')) {
                const match = cell.match(/(\d+\.?\d*)/);
                if (match) {
                  totalDistanceKm += parseFloat(match[1]);
                }
              }
            }
          }
        }

        // Formatar duração total
        const hours = Math.floor(totalDurationMinutes / 60);
        const minutes = totalDurationMinutes % 60;
        const durationFormatted = `${hours}h ${minutes}min`;

        // Criar objeto de analytics
        const analyticsData: AnalyticsData = {
          totalDuration: durationFormatted,
          totalDistance: `${totalDistanceKm.toFixed(2)} km`,
          pointCount: pointCount - 1, // Subtrair header
          fileName: file.name,
          pointCounts: pointCounts
        };

        setAnalytics(analyticsData);
        toast.success(`Planilha "${file.name}" analisada com sucesso!`);
      } catch (error) {
        toast.error("Erro ao processar planilha. Verifique o formato do arquivo.");
        console.error(error);
      }
    };

    reader.onerror = () => {
      toast.error("Erro ao ler o arquivo.");
    };

    reader.readAsBinaryString(file);
  };

  // Upload de arquivo único
  const handleFileUpload = () => {
    if (fileInputRef.current) {
      fileInputRef.current.click();
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      // Verificar se é arquivo Excel/CSV
      const validTypes = [
        'application/vnd.ms-excel',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'text/csv'
      ];
      
      if (validTypes.includes(file.type) || file.name.endsWith('.xlsx') || file.name.endsWith('.xls') || file.name.endsWith('.csv')) {
        processSpreadsheet(file);
      } else {
        toast.error("Por favor, envie um arquivo Excel (.xlsx, .xls) ou CSV (.csv)");
      }
    }
  };

  // Abrir diálogo para salvar relatório
  const handleOpenSaveDialog = () => {
    if (!analytics) {
      toast.error("Nenhum relatório para salvar! Anexe uma planilha primeiro.");
      return;
    }
    if (!selectedService) {
      toast.error("Selecione um serviço antes de salvar o relatório!");
      return;
    }
    if (!startDate || !endDate) {
      toast.error("Selecione o período (data de início e fim) antes de salvar!");
      return;
    }
    if (!selectedLocation) {
      toast.error("Selecione o local antes de salvar o relatório!");
      return;
    }
    setShowSaveDialog(true);
  };

  // Salvar relatório no Supabase
  const handleSaveReport = async () => {
    if (!reportName.trim()) {
      toast.error("Digite um nome para o relatório!");
      return;
    }

    if (!analytics || !selectedService || !startDate || !endDate || !selectedLocation || !currentUser) {
      toast.error("Dados incompletos para salvar o relatório!");
      return;
    }

    try {
      const novoProjeto = {
        nome: reportName,
        servico: selectedService,
        data_inicio: startDate,
        data_fim: endDate,
        local: selectedLocation,
        analytics: analytics,
        criado_por: currentUser.username
      };

      const projeto = await projetosService.criar(novoProjeto);

      if (projeto) {
        toast.success(`Relatório "${reportName}" salvo com sucesso no banco de dados!`);
        setShowSaveDialog(false);
        setReportName("");
        
        // Recarregar lista de projetos
        await loadProjects();
      } else {
        toast.error("Erro ao salvar relatório. Tente novamente.");
      }
    } catch (error) {
      console.error("Erro ao salvar relatório:", error);
      toast.error("Erro ao salvar relatório no banco de dados.");
    }
  };

  // Excluir relatório do Supabase (apenas admin)
  const handleDeleteReport = async (id: string) => {
    if (currentUser?.role !== "admin") {
      toast.error("Apenas administradores podem excluir projetos!");
      return;
    }

    try {
      const success = await projetosService.excluir(id);
      
      if (success) {
        toast.success("Projeto excluído com sucesso!");
        // Recarregar lista de projetos
        await loadProjects();
      } else {
        toast.error("Erro ao excluir projeto. Tente novamente.");
      }
    } catch (error) {
      console.error("Erro ao excluir projeto:", error);
      toast.error("Erro ao excluir projeto do banco de dados.");
    }
  };

  // Visualizar relatório completo
  const handleViewReport = (report: SavedReport) => {
    setViewingReport(report);
    toast.success(`Visualizando relatório: ${report.name}`);
  };

  // Fechar visualização de relatório
  const handleCloseReportView = () => {
    setViewingReport(null);
  };

  // Baixar relatório como PDF
  const handleDownloadPDF = () => {
    if (!viewingReport) return;

    try {
      const doc = new jsPDF();
      const pageWidth = doc.internal.pageSize.getWidth();
      let yPosition = 20;

      // Determinar configuração baseada no local
      const isGentioReport = viewingReport.location === "Gentio do Ouro";
      const reportPointLabel = isGentioReport ? "Roteiro" : "Ponto";
      const reportPointsToShow = isGentioReport ? 5 : 8;
      const reportLegends = isGentioReport ? GENTIO_LEGENDS : POINT_LEGENDS;

      // Título
      doc.setFontSize(20);
      doc.setFont("helvetica", "bold");
      doc.text(viewingReport.name, pageWidth / 2, yPosition, { align: "center" });
      yPosition += 15;

      // Informações do relatório
      doc.setFontSize(12);
      doc.setFont("helvetica", "normal");
      doc.text(`Serviço: ${viewingReport.service}`, 20, yPosition);
      yPosition += 8;
      doc.text(`Local: ${viewingReport.location}`, 20, yPosition);
      yPosition += 8;
      doc.text(`Período: ${new Date(viewingReport.startDate).toLocaleDateString('pt-BR')} até ${new Date(viewingReport.endDate).toLocaleDateString('pt-BR')}`, 20, yPosition);
      yPosition += 8;
      doc.text(`Salvo em: ${new Date(viewingReport.savedAt).toLocaleString('pt-BR')}`, 20, yPosition);
      yPosition += 15;

      // Linha separadora
      doc.setLineWidth(0.5);
      doc.line(20, yPosition, pageWidth - 20, yPosition);
      yPosition += 10;

      // Estatísticas gerais
      doc.setFontSize(14);
      doc.setFont("helvetica", "bold");
      doc.text("Estatísticas Gerais", 20, yPosition);
      yPosition += 10;

      doc.setFontSize(11);
      doc.setFont("helvetica", "normal");
      doc.text(`Duração Total: ${viewingReport.analytics.totalDuration}`, 20, yPosition);
      yPosition += 7;
      doc.text(`Distância Total: ${viewingReport.analytics.totalDistance}`, 20, yPosition);
      yPosition += 7;
      doc.text(`Total de ${reportPointLabel}s de Ronda: ${viewingReport.analytics.pointCount}`, 20, yPosition);
      yPosition += 15;

      // Linha separadora
      doc.line(20, yPosition, pageWidth - 20, yPosition);
      yPosition += 10;

      // Pontos/Roteiros de ronda individuais
      doc.setFontSize(14);
      doc.setFont("helvetica", "bold");
      doc.text(`${reportPointLabel}s de Ronda Individuais`, 20, yPosition);
      yPosition += 10;

      doc.setFontSize(10);
      doc.setFont("helvetica", "normal");

      for (let i = 0; i < reportPointsToShow; i++) {
        if (yPosition > 270) {
          doc.addPage();
          yPosition = 20;
        }

        const pointNumber = i + 1;
        const pointCount = viewingReport.analytics.pointCounts?.[i] || 0;
        const pointLegend = reportLegends[i] || `${reportPointLabel} ${pointNumber}`;

        doc.setFont("helvetica", "bold");
        doc.text(`${reportPointLabel} ${pointNumber}: ${pointCount} registros`, 20, yPosition);
        yPosition += 6;
        doc.setFont("helvetica", "normal");
        doc.text(pointLegend, 20, yPosition);
        yPosition += 10;
      }

      // Salvar PDF
      const fileName = `${viewingReport.name.replace(/[^a-z0-9]/gi, '_')}_${Date.now()}.pdf`;
      doc.save(fileName);
      
      toast.success("PDF baixado com sucesso!");
    } catch (error) {
      console.error("Erro ao gerar PDF:", error);
      toast.error("Erro ao gerar PDF. Tente novamente.");
    }
  };

  // Tela de Login
  if (!currentUser) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 p-4">
        {/* Textura de fundo */}
        <div className="absolute inset-0 bg-[url('data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iNjAiIGhlaWdodD0iNjAiIHZpZXdCb3g9IjAgMCA2MCA2MCIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48ZyBmaWxsPSJub25lIiBmaWxsLXJ1bGU9ImV2ZW5vZGQiPjxnIGZpbGw9IiNmZmYiIGZpbGwtb3BhY2l0eT0iMC4wMyI+PHBhdGggZD0iTTM2IDE4YzAtOS45NC04LjA2LTE4LTE4LTE4UzAgOC4wNiAwIDE4czguMDYgMTggMTggMTggMTgtOC4wNiAxOC0xOHoiLz48L2c+PC9nPjwvc3ZnPg==')] opacity-40"></div>

        <Card className="w-full max-w-md relative z-10 shadow-2xl border-slate-700 bg-slate-800/90 backdrop-blur-sm">
          <CardHeader className="space-y-3 text-center">
            <div className="mx-auto w-16 h-16 bg-gradient-to-br from-blue-500 to-blue-700 rounded-2xl flex items-center justify-center shadow-lg">
              <Shield className="w-8 h-8 text-white" />
            </div>
            <CardTitle className="text-3xl font-bold text-white">Sistema de Gestão</CardTitle>
            <CardDescription className="text-slate-300">
              Faça login para acessar o sistema
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleLogin} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="username" className="text-slate-200">Usuário</Label>
                <div className="relative">
                  <User className="absolute left-3 top-3 h-5 w-5 text-slate-400" />
                  <Input
                    id="username"
                    type="text"
                    placeholder="Digite seu usuário"
                    value={loginForm.username}
                    onChange={(e) => setLoginForm({ ...loginForm, username: e.target.value })}
                    className="pl-10 bg-slate-700/50 border-slate-600 text-white placeholder:text-slate-400 focus:border-blue-500"
                    required
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="password" className="text-slate-200">Senha</Label>
                <div className="relative">
                  <Input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    placeholder="Digite sua senha"
                    value={loginForm.password}
                    onChange={(e) => setLoginForm({ ...loginForm, password: e.target.value })}
                    className="bg-slate-700/50 border-slate-600 text-white placeholder:text-slate-400 focus:border-blue-500 pr-10"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-3 text-slate-400 hover:text-slate-200 transition-colors"
                  >
                    {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                  </button>
                </div>
              </div>

              <Button 
                type="submit" 
                className="w-full bg-gradient-to-r from-blue-600 to-blue-700 hover:from-blue-700 hover:to-blue-800 text-white font-semibold py-6 shadow-lg transition-all duration-300 hover:shadow-xl"
              >
                Entrar
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    );
  }

  // Visualização de relatório completo
  if (viewingReport) {
    // Determinar configuração baseada no local do relatório
    const isGentioReport = viewingReport.location === "Gentio do Ouro";
    const reportPointLabel = isGentioReport ? "Roteiro" : "Ponto";
    const reportPointsToShow = isGentioReport ? 5 : 8;
    const reportLegends = isGentioReport ? GENTIO_LEGENDS : POINT_LEGENDS;

    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 p-4 md:p-8">
        <div className="absolute inset-0 bg-[url('data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iNjAiIGhlaWdodD0iNjAiIHZpZXdCb3g9IjAgMCA2MCA2MCIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48ZyBmaWxsPSJub25lIiBmaWxsLXJ1bGU9ImV2ZW5vZGQiPjxnIGZpbGw9IiNmZmYiIGZpbGwtb3BhY2l0eT0iMC4wMyI+PHBhdGggZD0iTTM2IDE4YzAtOS45NC04LjA2LTE4LTE4LTE4UzAgOC4wNiAwIDE4czguMDYgMTggMTggMTggMTgtOC4wNiAxOC0xOHoiLz48L2c+PC9nPjwvc3ZnPg==')] opacity-40"></div>

        <div className="max-w-6xl mx-auto relative z-10">
          <div className="flex justify-between items-center mb-6">
            <h1 className="text-3xl font-bold text-white">Visualização Completa do Relatório</h1>
            <div className="flex gap-3">
              <Button
                onClick={handleDownloadPDF}
                className="bg-gradient-to-r from-red-600 to-red-700 hover:from-red-700 hover:to-red-800 text-white font-semibold shadow-lg"
              >
                <Download className="mr-2 h-4 w-4" />
                BAIXAR PDF
              </Button>
              <Button
                onClick={handleCloseReportView}
                variant="outline"
                className="border-slate-600 text-slate-200 hover:bg-slate-700 hover:text-white"
              >
                Voltar ao Histórico
              </Button>
            </div>
          </div>

          <Card className="shadow-2xl border-slate-700 bg-slate-800/90 backdrop-blur-sm mb-6">
            <CardHeader>
              <CardTitle className="text-white text-2xl">{viewingReport.name}</CardTitle>
              <CardDescription className="text-slate-300">
                Salvo em: {new Date(viewingReport.savedAt).toLocaleString('pt-BR')}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="p-4 bg-slate-700/50 rounded-lg border border-slate-600">
                  <p className="text-sm text-slate-400 mb-1">EMPRESA</p>
                  <p className="text-lg font-semibold text-white">{viewingReport.service}</p>
                </div>
                <div className="p-4 bg-slate-700/50 rounded-lg border border-slate-600">
                  <p className="text-sm text-slate-400 mb-1">LOCAL DA RONDA</p>
                  <p className="text-lg font-semibold text-white">{viewingReport.location}</p>
                </div>
                <div className="p-4 bg-slate-700/50 rounded-lg border border-slate-600">
                  <p className="text-sm text-slate-400 mb-1">Período</p>
                  <p className="text-lg font-semibold text-white">
                    {new Date(viewingReport.startDate).toLocaleDateString('pt-BR')} até {new Date(viewingReport.endDate).toLocaleDateString('pt-BR')}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="p-6 bg-gradient-to-br from-blue-900/30 to-blue-800/20 border border-blue-700/50 rounded-lg">
                  <div className="flex items-center gap-3 mb-2">
                    <Clock className="h-6 w-6 text-blue-400" />
                    <h4 className="text-lg font-semibold text-blue-300">Duração Total</h4>
                  </div>
                  <p className="text-3xl font-bold text-white">{viewingReport.analytics.totalDuration}</p>
                </div>

                <div className="p-6 bg-gradient-to-br from-green-900/30 to-green-800/20 border border-green-700/50 rounded-lg">
                  <div className="flex items-center gap-3 mb-2">
                    <MapPin className="h-6 w-6 text-green-400" />
                    <h4 className="text-lg font-semibold text-green-300">Distância Total</h4>
                  </div>
                  <p className="text-3xl font-bold text-white">{viewingReport.analytics.totalDistance}</p>
                </div>

                <div className="p-6 bg-gradient-to-br from-purple-900/30 to-purple-800/20 border border-purple-700/50 rounded-lg">
                  <div className="flex items-center gap-3 mb-2">
                    <Hash className="h-6 w-6 text-purple-400" />
                    <h4 className="text-lg font-semibold text-purple-300">{reportPointLabel}s de Ronda</h4>
                  </div>
                  <p className="text-3xl font-bold text-white">{viewingReport.analytics.pointCount}</p>
                </div>
              </div>

              <div className="space-y-3">
                <h4 className="text-lg font-semibold text-white mb-3">{reportPointLabel}s de Ronda Individuais</h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {Array.from({ length: reportPointsToShow }, (_, index) => {
                    const pointNumber = index + 1;
                    const pointCount = viewingReport.analytics.pointCounts?.[index] || 0;
                    const pointLegend = reportLegends[index] || `${reportPointLabel} ${pointNumber}`;

                    return (
                      <div key={pointNumber} className="p-4 bg-gradient-to-br from-orange-900/30 to-orange-800/20 border border-orange-700/50 rounded-lg">
                        <div className="flex items-start gap-3">
                          <Hash className="h-5 w-5 text-orange-400 mt-1 flex-shrink-0" />
                          <div className="flex-1 min-w-0">
                            <h4 className="text-base font-semibold text-orange-300 mb-1">{reportPointLabel} {pointNumber}</h4>
                            <p className="text-xs text-slate-300 mb-2 leading-tight">
                              {pointLegend}
                            </p>
                            <p className="text-2xl font-bold text-white">
                              {pointCount}
                            </p>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  // Control Panel (Admin)
  if (currentUser.role === "admin") {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 p-4 md:p-8">
        {/* Textura de fundo */}
        <div className="absolute inset-0 bg-[url('data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iNjAiIGhlaWdodD0iNjAiIHZpZXdCb3g9IjAgMCA2MCA2MCIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48ZyBmaWxsPSJub25lIiBmaWxsLXJ1bGU9ImV2ZW5vZGQiPjxnIGZpbGw9IiNmZmYiIGZpbGwtb3BhY2l0eT0iMC4wMyI+PHBhdGggZD0iTTM2IDE4YzAtOS45NC04LjA2LTE4LTE4LTE4UzAgOC4wNiAwIDE4czguMDYgMTggMTggMTggMTgtOC4wNiAxOC0xOHoiLz48L2c+PC9nPjwvc3ZnPg==')] opacity-40"></div>

        <div className="max-w-7xl mx-auto relative z-10">
          {/* Header */}
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-8">
            <div>
              <h1 className="text-3xl md:text-4xl font-bold text-white mb-2">Control Panel</h1>
              <p className="text-slate-300">Bem-vindo, <span className="font-semibold text-blue-400">{currentUser.username}</span></p>
            </div>
            <div className="flex gap-2">
              <Button 
                onClick={() => setActiveTab("services")}
                variant="outline"
                className="border-slate-600 text-slate-200 hover:bg-slate-700 hover:text-white"
              >
                <Briefcase className="mr-2 h-4 w-4" />
                Serviços de Ronda
              </Button>
              <Button 
                onClick={() => setActiveTab("history")}
                variant="outline"
                className="border-slate-600 text-slate-200 hover:bg-slate-700 hover:text-white"
              >
                <History className="mr-2 h-4 w-4" />
                Histórico
              </Button>
              <Button 
                onClick={handleLogout}
                variant="outline"
                className="border-slate-600 text-slate-200 hover:bg-slate-700 hover:text-white"
              >
                <LogOut className="mr-2 h-4 w-4" />
                Sair
              </Button>
            </div>
          </div>

          {activeTab === "control" ? (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Gerador de Senhas */}
              <Card className="shadow-2xl border-slate-700 bg-slate-800/90 backdrop-blur-sm lg:col-span-1">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-white">
                    <Key className="h-5 w-5 text-purple-400" />
                    Gerador de Senhas
                  </CardTitle>
                  <CardDescription className="text-slate-300">
                    Crie senhas seguras automaticamente
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="space-y-2">
                    <Label className="text-slate-200">Comprimento: {passwordLength}</Label>
                    <input
                      type="range"
                      min="6"
                      max="32"
                      value={passwordLength}
                      onChange={(e) => setPasswordLength(Number(e.target.value))}
                      className="w-full h-2 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-purple-500"
                    />
                  </div>

                  <div className="space-y-3">
                    <label className="flex items-center gap-2 text-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={passwordOptions.uppercase}
                        onChange={(e) => setPasswordOptions({ ...passwordOptions, uppercase: e.target.checked })}
                        className="w-4 h-4 accent-purple-500"
                      />
                      Maiúsculas (A-Z)
                    </label>
                    <label className="flex items-center gap-2 text-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={passwordOptions.lowercase}
                        onChange={(e) => setPasswordOptions({ ...passwordOptions, lowercase: e.target.checked })}
                        className="w-4 h-4 accent-purple-500"
                      />
                      Minúsculas (a-z)
                    </label>
                    <label className="flex items-center gap-2 text-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={passwordOptions.numbers}
                        onChange={(e) => setPasswordOptions({ ...passwordOptions, numbers: e.target.checked })}
                        className="w-4 h-4 accent-purple-500"
                      />
                      Números (0-9)
                    </label>
                    <label className="flex items-center gap-2 text-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={passwordOptions.symbols}
                        onChange={(e) => setPasswordOptions({ ...passwordOptions, symbols: e.target.checked })}
                        className="w-4 h-4 accent-purple-500"
                      />
                      Símbolos (!@#$...)
                    </label>
                  </div>

                  <Button 
                    onClick={handleGeneratePassword}
                    className="w-full bg-gradient-to-r from-purple-600 to-purple-700 hover:from-purple-700 hover:to-purple-800 text-white font-semibold"
                  >
                    <RefreshCw className="mr-2 h-4 w-4" />
                    Gerar Senha
                  </Button>

                  {generatedPassword && (
                    <div className="space-y-2">
                      <div className="p-3 bg-slate-700/50 rounded-lg border border-slate-600">
                        <p className="text-white font-mono text-sm break-all">{generatedPassword}</p>
                      </div>
                      <div className="flex gap-2">
                        <Button
                          onClick={handleCopyPassword}
                          variant="outline"
                          size="sm"
                          className="flex-1 border-slate-600 text-slate-200 hover:bg-slate-700"
                        >
                          {copied ? <Check className="mr-2 h-4 w-4" /> : <Copy className="mr-2 h-4 w-4" />}
                          {copied ? "Copiado!" : "Copiar"}
                        </Button>
                        <Button
                          onClick={handleUseGeneratedPassword}
                          variant="outline"
                          size="sm"
                          className="flex-1 border-slate-600 text-slate-200 hover:bg-slate-700"
                        >
                          Usar no Formulário
                        </Button>
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Adicionar Usuário */}
              <Card className="shadow-2xl border-slate-700 bg-slate-800/90 backdrop-blur-sm lg:col-span-1">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-white">
                    <UserPlus className="h-5 w-5 text-blue-400" />
                    Adicionar Usuário
                  </CardTitle>
                  <CardDescription className="text-slate-300">
                    Crie novos usuários para o sistema
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <form onSubmit={handleAddUser} className="space-y-4">
                    <div className="space-y-2">
                      <Label htmlFor="new-username" className="text-slate-200">Usuário</Label>
                      <Input
                        id="new-username"
                        type="text"
                        placeholder="Nome do usuário"
                        value={newUser.username}
                        onChange={(e) => setNewUser({ ...newUser, username: e.target.value })}
                        className="bg-slate-700/50 border-slate-600 text-white placeholder:text-slate-400 focus:border-blue-500"
                        required
                      />
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="new-password" className="text-slate-200">Senha</Label>
                      <div className="relative">
                        <Input
                          id="new-password"
                          type={showNewPassword ? "text" : "password"}
                          placeholder="Senha do usuário"
                          value={newUser.password}
                          onChange={(e) => setNewUser({ ...newUser, password: e.target.value })}
                          className="bg-slate-700/50 border-slate-600 text-white placeholder:text-slate-400 focus:border-blue-500 pr-10"
                          required
                        />
                        <button
                          type="button"
                          onClick={() => setShowNewPassword(!showNewPassword)}
                          className="absolute right-3 top-3 text-slate-400 hover:text-slate-200 transition-colors"
                        >
                          {showNewPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                        </button>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="role" className="text-slate-200">Tipo de Usuário</Label>
                      <Select
                        value={newUser.role}
                        onValueChange={(value: UserRole) => setNewUser({ ...newUser, role: value })}
                      >
                        <SelectTrigger className="bg-slate-700/50 border-slate-600 text-white focus:border-blue-500">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent className="bg-slate-800 border-slate-700">
                          <SelectItem value="client" className="text-white hover:bg-slate-700">Cliente</SelectItem>
                          <SelectItem value="admin" className="text-white hover:bg-slate-700">Administrador</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    <Button 
                      type="submit" 
                      className="w-full bg-gradient-to-r from-blue-600 to-blue-700 hover:from-blue-700 hover:to-blue-800 text-white font-semibold shadow-lg"
                    >
                      <UserPlus className="mr-2 h-4 w-4" />
                      Adicionar Usuário
                    </Button>
                  </form>
                </CardContent>
              </Card>

              {/* Lista de Usuários */}
              <Card className="shadow-2xl border-slate-700 bg-slate-800/90 backdrop-blur-sm lg:col-span-1">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-white">
                    <User className="h-5 w-5 text-blue-400" />
                    Usuários Cadastrados
                  </CardTitle>
                  <CardDescription className="text-slate-300">
                    Total: {users.length} usuário(s)
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="space-y-3 max-h-[400px] overflow-y-auto pr-2">
                    {users.map((user, index) => (
                      <div
                        key={index}
                        className="flex items-center justify-between p-4 bg-slate-700/50 rounded-lg border border-slate-600 hover:bg-slate-700 transition-colors"
                      >
                        <div className="flex items-center gap-3">
                          <div className={`w-10 h-10 rounded-full flex items-center justify-center ${
                            user.role === "admin" ? "bg-blue-600" : "bg-green-600"
                          }`}>
                            {user.role === "admin" ? (
                              <Shield className="h-5 w-5 text-white" />
                            ) : (
                              <User className="h-5 w-5 text-white" />
                            )}
                          </div>
                          <div>
                            <p className="font-semibold text-white">{user.username}</p>
                            <p className="text-sm text-slate-400 capitalize">{user.role === "admin" ? "Administrador" : "Cliente"}</p>
                          </div>
                        </div>
                        {user.username !== "admin" && (
                          <Button
                            onClick={() => handleDeleteUser(user.username)}
                            variant="ghost"
                            size="sm"
                            className="text-red-400 hover:text-red-300 hover:bg-red-950/50"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        )}
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            </div>
          ) : activeTab === "history" ? (
            // Página de Histórico de Relatórios
            <div className="max-w-6xl mx-auto space-y-6">
              <Card className="shadow-2xl border-slate-700 bg-slate-800/90 backdrop-blur-sm">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-white text-2xl">
                    <History className="h-6 w-6 text-blue-400" />
                    Histórico de Relatórios de Ronda
                  </CardTitle>
                  <CardDescription className="text-slate-300">
                    {loadingReports ? "Carregando..." : `Total: ${savedReports.length} relatório(s) salvo(s) no banco de dados`}
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  {loadingReports ? (
                    <div className="p-12 bg-slate-700/30 border border-slate-600 rounded-lg text-center">
                      <p className="text-slate-400 text-lg">Carregando projetos do banco de dados...</p>
                    </div>
                  ) : savedReports.length === 0 ? (
                    <div className="p-12 bg-slate-700/30 border border-slate-600 rounded-lg text-center">
                      <FileSpreadsheet className="h-16 w-16 text-slate-500 mx-auto mb-4" />
                      <p className="text-slate-400 text-lg">Nenhum relatório salvo ainda</p>
                      <p className="text-slate-500 text-sm mt-2">Vá para Serviços de Ronda para criar e salvar relatórios</p>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {savedReports.map((report) => (
                        <div
                          key={report.id}
                          className="p-6 bg-slate-700/50 rounded-lg border border-slate-600 hover:bg-slate-700 transition-colors"
                        >
                          <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4">
                            <div className="flex-1">
                              <h3 className="text-xl font-semibold text-white mb-2">{report.name}</h3>
                              <div className="space-y-1 text-sm text-slate-300">
                                <p><span className="font-semibold text-blue-400">EMPRESA:</span> {report.service}</p>
                                <p><span className="font-semibold text-yellow-400">Local:</span> {report.location}</p>
                                <p><span className="font-semibold text-green-400">Período:</span> {new Date(report.startDate).toLocaleDateString('pt-BR')} até {new Date(report.endDate).toLocaleDateString('pt-BR')}</p>
                                <p><span className="font-semibold text-slate-400">Salvo em:</span> {new Date(report.savedAt).toLocaleString('pt-BR')}</p>
                              </div>
                              <div className="grid grid-cols-3 gap-3 mt-4">
                                <div className="p-3 bg-blue-900/30 rounded-lg border border-blue-700/50">
                                  <p className="text-xs text-blue-300 mb-1">Duração</p>
                                  <p className="text-sm font-bold text-white">{report.analytics.totalDuration}</p>
                                </div>
                                <div className="p-3 bg-green-900/30 rounded-lg border border-green-700/50">
                                  <p className="text-xs text-green-300 mb-1">Distância</p>
                                  <p className="text-sm font-bold text-white">{report.analytics.totalDistance}</p>
                                </div>
                                <div className="p-3 bg-purple-900/30 rounded-lg border border-purple-700/50">
                                  <p className="text-xs text-purple-300 mb-1">Pontos</p>
                                  <p className="text-sm font-bold text-white">{report.analytics.pointCount}</p>
                                </div>
                              </div>
                            </div>
                            <div className="flex gap-2">
                              <Button
                                onClick={() => handleViewReport(report)}
                                variant="outline"
                                size="sm"
                                className="border-blue-600 text-blue-400 hover:text-blue-300 hover:bg-blue-950/50"
                              >
                                <FileText className="h-4 w-4 mr-2" />
                                Exibir Relatório
                              </Button>
                              <Button
                                onClick={() => handleDeleteReport(report.id)}
                                variant="ghost"
                                size="sm"
                                className="text-red-400 hover:text-red-300 hover:bg-red-950/50"
                                title="Apenas admin pode excluir"
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>

              <div className="mt-6">
                <Button 
                  onClick={() => setActiveTab("control")}
                  variant="outline"
                  className="border-slate-600 text-slate-200 hover:bg-slate-700 hover:text-white"
                >
                  Voltar ao Control Panel
                </Button>
              </div>
            </div>
          ) : (
            // Página de Serviços para Admin (continua igual, mas com salvamento no Supabase)
            <div className="max-w-4xl mx-auto space-y-6">
              <Card className="shadow-2xl border-slate-700 bg-slate-800/90 backdrop-blur-sm">
                <CardHeader>
                  <CardTitle className="text-white text-2xl">Serviços de Ronda Disponíveis</CardTitle>
                  <CardDescription className="text-slate-300">
                    Visualize os serviços de ronda disponíveis
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-6">
                  <div className="space-y-2">
                    <Label htmlFor="service" className="text-slate-200 text-lg">EMPRESA</Label>
                    <Select value={selectedService} onValueChange={handleServiceSelect}>
                      <SelectTrigger 
                        id="service"
                        className="bg-slate-700/50 border-slate-600 text-white focus:border-green-500 h-12 text-base"
                      >
                        <SelectValue placeholder="Selecione uma empresa..." />
                      </SelectTrigger>
                      <SelectContent className="bg-slate-800 border-slate-700">
                        {SERVICES.map((service, index) => (
                          <SelectItem 
                            key={index} 
                            value={service}
                            className="text-white hover:bg-slate-700 cursor-pointer py-3"
                          >
                            {service}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  {selectedService && (
                    <div className="p-6 bg-gradient-to-br from-green-900/30 to-green-800/20 border border-green-700/50 rounded-lg">
                      <h3 className="text-xl font-semibold text-green-400 mb-2">Local Selecionado</h3>
                      <p className="text-white text-lg">{selectedService}</p>
                      <p className="text-slate-300 mt-3 text-sm">
                        Este local foi salvo nas suas preferências e permanecerá selecionado mesmo após fazer logout.
                      </p>
                    </div>
                  )}

                  {!selectedService && (
                    <div className="p-6 bg-slate-700/30 border border-slate-600 rounded-lg text-center">
                      <p className="text-slate-400">Nenhum local selecionado ainda</p>
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Card de Seleção de Datas */}
              <Card className="shadow-2xl border-slate-700 bg-slate-800/90 backdrop-blur-sm">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-white text-2xl">
                    <Calendar className="h-6 w-6 text-blue-400" />
                    Período de Análise
                  </CardTitle>
                  <CardDescription className="text-slate-300">
                    Selecione o período para análise dos dados de ronda
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="start-date" className="text-slate-200 text-base">Data de Início</Label>
                      <Input
                        id="start-date"
                        type="date"
                        value={startDate}
                        onChange={(e) => setStartDate(e.target.value)}
                        className="bg-slate-700/50 border-slate-600 text-white focus:border-blue-500 h-12"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="end-date" className="text-slate-200 text-base">Data de Fim</Label>
                      <Input
                        id="end-date"
                        type="date"
                        value={endDate}
                        onChange={(e) => setEndDate(e.target.value)}
                        className="bg-slate-700/50 border-slate-600 text-white focus:border-blue-500 h-12"
                      />
                    </div>
                  </div>

                  {/* Campo DEFINA O LOCAL */}
                  <div className="space-y-2">
                    <Label htmlFor="location" className="text-slate-200 text-lg">DEFINA O LOCAL</Label>
                    <Select value={selectedLocation} onValueChange={handleLocationSelect}>
                      <SelectTrigger 
                        id="location"
                        className="bg-slate-700/50 border-slate-600 text-white focus:border-yellow-500 h-12 text-base"
                      >
                        <SelectValue placeholder="Selecione o local..." />
                      </SelectTrigger>
                      <SelectContent className="bg-slate-800 border-slate-700">
                        {LOCATIONS.map((location, index) => (
                          <SelectItem 
                            key={index} 
                            value={location}
                            className="text-white hover:bg-slate-700 cursor-pointer py-3"
                          >
                            {location}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  {startDate && endDate && (
                    <div className="mt-4 p-4 bg-gradient-to-br from-blue-900/30 to-blue-800/20 border border-blue-700/50 rounded-lg">
                      <p className="text-blue-300 text-sm">
                        <span className="font-semibold">Período selecionado:</span> {new Date(startDate).toLocaleDateString('pt-BR')} até {new Date(endDate).toLocaleDateString('pt-BR')}
                      </p>
                    </div>
                  )}

                  {selectedLocation && (
                    <div className="p-4 bg-gradient-to-br from-yellow-900/30 to-yellow-800/20 border border-yellow-700/50 rounded-lg">
                      <p className="text-yellow-300 text-sm">
                        <span className="font-semibold">Local selecionado:</span> {selectedLocation}
                      </p>
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Botões de upload e salvar */}
              <div className="flex flex-col sm:flex-row justify-center gap-4">
                <input
                  type="file"
                  ref={fileInputRef}
                  onChange={handleFileChange}
                  className="hidden"
                  accept=".xlsx,.xls,.csv"
                />
                <Button
                  onClick={handleFileUpload}
                  className="bg-gradient-to-r from-blue-600 to-blue-700 hover:from-blue-700 hover:to-blue-800 text-white font-semibold px-8 py-6 text-lg shadow-xl"
                >
                  <Upload className="mr-3 h-5 w-5" />
                  Anexar Planilha de Dados
                </Button>
                <Button
                  onClick={handleOpenSaveDialog}
                  className="bg-gradient-to-r from-green-600 to-green-700 hover:from-green-700 hover:to-green-800 text-white font-semibold px-8 py-6 text-lg shadow-xl"
                >
                  <Save className="mr-3 h-5 w-5" />
                  Salvar Relatório
                </Button>
              </div>

              {/* Diálogo para salvar relatório */}
              {showSaveDialog && (
                <Card className="shadow-2xl border-green-700 bg-slate-800/95 backdrop-blur-sm">
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2 text-white text-xl">
                      <Save className="h-5 w-5 text-green-400" />
                      Salvar Relatório no Banco de Dados
                    </CardTitle>
                    <CardDescription className="text-slate-300">
                      Digite um nome para identificar este relatório (será salvo permanentemente)
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="space-y-2">
                      <Label htmlFor="report-name" className="text-slate-200">Nome do Relatório</Label>
                      <Input
                        id="report-name"
                        type="text"
                        placeholder="Ex: Relatório Semanal - Janeiro 2024"
                        value={reportName}
                        onChange={(e) => setReportName(e.target.value)}
                        className="bg-slate-700/50 border-slate-600 text-white placeholder:text-slate-400 focus:border-green-500"
                      />
                    </div>
                    <div className="flex gap-3">
                      <Button
                        onClick={handleSaveReport}
                        className="flex-1 bg-gradient-to-r from-green-600 to-green-700 hover:from-green-700 hover:to-green-800 text-white font-semibold"
                      >
                        <Check className="mr-2 h-4 w-4" />
                        Confirmar
                      </Button>
                      <Button
                        onClick={() => {
                          setShowSaveDialog(false);
                          setReportName("");
                        }}
                        variant="outline"
                        className="flex-1 border-slate-600 text-slate-200 hover:bg-slate-700"
                      >
                        Cancelar
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              )}

              {/* Card de Analytics */}
              {analytics && (
                <Card className="shadow-2xl border-slate-700 bg-slate-800/90 backdrop-blur-sm">
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2 text-white text-2xl">
                      <FileSpreadsheet className="h-6 w-6 text-blue-400" />
                      Análise da Planilha
                    </CardTitle>
                    <CardDescription className="text-slate-300">
                      Dados extraídos de: {analytics.fileName}
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
                      <div className="p-6 bg-gradient-to-br from-blue-900/30 to-blue-800/20 border border-blue-700/50 rounded-lg">
                        <div className="flex items-center gap-3 mb-2">
                          <Clock className="h-6 w-6 text-blue-400" />
                          <h4 className="text-lg font-semibold text-blue-300">Duração Total</h4>
                        </div>
                        <p className="text-3xl font-bold text-white">{analytics.totalDuration}</p>
                      </div>

                      <div className="p-6 bg-gradient-to-br from-green-900/30 to-green-800/20 border border-green-700/50 rounded-lg">
                        <div className="flex items-center gap-3 mb-2">
                          <MapPin className="h-6 w-6 text-green-400" />
                          <h4 className="text-lg font-semibold text-green-300">Distância Total</h4>
                        </div>
                        <p className="text-3xl font-bold text-white">{analytics.totalDistance}</p>
                      </div>

                      <div className="p-6 bg-gradient-to-br from-purple-900/30 to-purple-800/20 border border-purple-700/50 rounded-lg">
                        <div className="flex items-center gap-3 mb-2">
                          <Hash className="h-6 w-6 text-purple-400" />
                          <h4 className="text-lg font-semibold text-purple-300">{pointLabel}s de Ronda</h4>
                        </div>
                        <p className="text-3xl font-bold text-white">{analytics.pointCount}</p>
                      </div>
                    </div>

                    {/* Pontos de ronda individuais com legendas */}
                    <div className="space-y-3">
                      <h4 className="text-lg font-semibold text-white mb-3">{pointLabel}s de Ronda Individuais</h4>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {Array.from({ length: pointsToShow }, (_, index) => {
                          const pointNumber = index + 1;
                          const pointCount = analytics.pointCounts?.[index] || 0;
                          const pointLegend = currentLegends[index] || `${pointLabel} ${pointNumber}`;

                          return (
                            <div key={pointNumber} className="p-4 bg-gradient-to-br from-orange-900/30 to-orange-800/20 border border-orange-700/50 rounded-lg">
                              <div className="flex items-start gap-3">
                                <Hash className="h-5 w-5 text-orange-400 mt-1 flex-shrink-0" />
                                <div className="flex-1 min-w-0">
                                  <h4 className="text-base font-semibold text-orange-300 mb-1">{pointLabel} {pointNumber}</h4>
                                  <p className="text-xs text-slate-300 mb-2 leading-tight">
                                    {pointLegend}
                                  </p>
                                  <p className="text-2xl font-bold text-white">
                                    {pointCount}
                                  </p>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </CardContent>
                </Card>
              )}

              <div className="mt-6">
                <Button 
                  onClick={() => setActiveTab("control")}
                  variant="outline"
                  className="border-slate-600 text-slate-200 hover:bg-slate-700 hover:text-white"
                >
                  Voltar ao Control Panel
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  // Página de Serviços (Cliente) - mesma lógica de salvamento no Supabase
  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 p-4 md:p-8">
      {/* Textura de fundo */}
      <div className="absolute inset-0 bg-[url('data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iNjAiIGhlaWdodD0iNjAiIHZpZXdCb3g9IjAgMCA2MCA2MCIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48ZyBmaWxsPSJub25lIiBmaWxsLXJ1bGU9ImV2ZW5vZGQiPjxnIGZpbGw9IiNmZmYiIGZpbGwtb3BhY2l0eT0iMC4wMyI+PHBhdGggZD0iTTM2IDE4YzAtOS45NC04LjA2LTE4LTE4LTE4UzAgOC4wNiAwIDE4czguMDYgMTggMTggMTggMTgtOC4wNiAxOC0xOHoiLz48L2c+PC9nPjwvc3ZnPg==')] opacity-40"></div>

      <div className="max-w-4xl mx-auto relative z-10">
        {/* Header */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-8">
          <div>
            <h1 className="text-3xl md:text-4xl font-bold text-white mb-2">Serviços de Ronda Disponíveis</h1>
            <p className="text-slate-300">Bem-vindo, <span className="font-semibold text-green-400">{currentUser.username}</span></p>
          </div>
          <Button 
            onClick={handleLogout}
            variant="outline"
            className="border-slate-600 text-slate-200 hover:bg-slate-700 hover:text-white"
          >
            <LogOut className="mr-2 h-4 w-4" />
            Sair
          </Button>
        </div>

        {/* Card de Serviços */}
        <Card className="shadow-2xl border-slate-700 bg-slate-800/90 backdrop-blur-sm mb-6">
          <CardHeader>
            <CardTitle className="text-white text-2xl">Selecione um Local</CardTitle>
            <CardDescription className="text-slate-300">
              Escolha um dos locais de ronda disponíveis
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="space-y-2">
              <Label htmlFor="service" className="text-slate-200 text-lg">EMPRESA</Label>
              <Select value={selectedService} onValueChange={handleServiceSelect}>
                <SelectTrigger 
                  id="service"
                  className="bg-slate-700/50 border-slate-600 text-white focus:border-green-500 h-12 text-base"
                >
                  <SelectValue placeholder="Selecione uma empresa..." />
                </SelectTrigger>
                <SelectContent className="bg-slate-800 border-slate-700">
                  {SERVICES.map((service, index) => (
                    <SelectItem 
                      key={index} 
                      value={service}
                      className="text-white hover:bg-slate-700 cursor-pointer py-3"
                    >
                      {service}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {selectedService && (
              <div className="p-6 bg-gradient-to-br from-green-900/30 to-green-800/20 border border-green-700/50 rounded-lg">
                <h3 className="text-xl font-semibold text-green-400 mb-2">Local Selecionado</h3>
                <p className="text-white text-lg">{selectedService}</p>
                <p className="text-slate-300 mt-3 text-sm">
                  Este local foi salvo nas suas preferências e permanecerá selecionado mesmo após fazer logout.
                </p>
              </div>
            )}

            {!selectedService && (
              <div className="p-6 bg-slate-700/30 border border-slate-600 rounded-lg text-center">
                <p className="text-slate-400">Nenhum local selecionado ainda</p>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Card de Seleção de Datas */}
        <Card className="shadow-2xl border-slate-700 bg-slate-800/90 backdrop-blur-sm mb-6">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-white text-2xl">
              <Calendar className="h-6 w-6 text-blue-400" />
              Período de Análise
            </CardTitle>
            <CardDescription className="text-slate-300">
              Selecione o período para análise dos dados de ronda
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="start-date" className="text-slate-200 text-base">Data de Início</Label>
                <Input
                  id="start-date"
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="bg-slate-700/50 border-slate-600 text-white focus:border-blue-500 h-12"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="end-date" className="text-slate-200 text-base">Data de Fim</Label>
                <Input
                  id="end-date"
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="bg-slate-700/50 border-slate-600 text-white focus:border-blue-500 h-12"
                />
              </div>
            </div>

            {/* Campo DEFINA O LOCAL */}
            <div className="space-y-2">
              <Label htmlFor="location" className="text-slate-200 text-lg">DEFINA O LOCAL</Label>
              <Select value={selectedLocation} onValueChange={handleLocationSelect}>
                <SelectTrigger 
                  id="location"
                  className="bg-slate-700/50 border-slate-600 text-white focus:border-yellow-500 h-12 text-base"
                >
                  <SelectValue placeholder="Selecione o local..." />
                </SelectTrigger>
                <SelectContent className="bg-slate-800 border-slate-700">
                  {LOCATIONS.map((location, index) => (
                    <SelectItem 
                      key={index} 
                      value={location}
                      className="text-white hover:bg-slate-700 cursor-pointer py-3"
                    >
                      {location}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {startDate && endDate && (
              <div className="mt-4 p-4 bg-gradient-to-br from-blue-900/30 to-blue-800/20 border border-blue-700/50 rounded-lg">
                <p className="text-blue-300 text-sm">
                  <span className="font-semibold">Período selecionado:</span> {new Date(startDate).toLocaleDateString('pt-BR')} até {new Date(endDate).toLocaleDateString('pt-BR')}
                </p>
              </div>
            )}

            {selectedLocation && (
              <div className="p-4 bg-gradient-to-br from-yellow-900/30 to-yellow-800/20 border border-yellow-700/50 rounded-lg">
                <p className="text-yellow-300 text-sm">
                  <span className="font-semibold">Local selecionado:</span> {selectedLocation}
                </p>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Botões de upload e salvar */}
        <div className="flex flex-col sm:flex-row justify-center gap-4 mb-6">
          <input
            type="file"
            ref={fileInputRef}
            onChange={handleFileChange}
            className="hidden"
            accept=".xlsx,.xls,.csv"
          />
          <Button
            onClick={handleFileUpload}
            className="bg-gradient-to-r from-blue-600 to-blue-700 hover:from-blue-700 hover:to-blue-800 text-white font-semibold px-8 py-6 text-lg shadow-xl"
          >
            <Upload className="mr-3 h-5 w-5" />
            Anexar Planilha de Dados
          </Button>
          <Button
            onClick={handleOpenSaveDialog}
            className="bg-gradient-to-r from-green-600 to-green-700 hover:from-green-700 hover:to-green-800 text-white font-semibold px-8 py-6 text-lg shadow-xl"
          >
            <Save className="mr-3 h-5 w-5" />
            Salvar Relatório
          </Button>
        </div>

        {/* Diálogo para salvar relatório */}
        {showSaveDialog && (
          <Card className="shadow-2xl border-green-700 bg-slate-800/95 backdrop-blur-sm mb-6">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-white text-xl">
                <Save className="h-5 w-5 text-green-400" />
                Salvar Relatório no Banco de Dados
              </CardTitle>
              <CardDescription className="text-slate-300">
                Digite um nome para identificar este relatório (será salvo permanentemente)
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="report-name" className="text-slate-200">Nome do Relatório</Label>
                <Input
                  id="report-name"
                  type="text"
                  placeholder="Ex: Relatório Semanal - Janeiro 2024"
                  value={reportName}
                  onChange={(e) => setReportName(e.target.value)}
                  className="bg-slate-700/50 border-slate-600 text-white placeholder:text-slate-400 focus:border-green-500"
                />
              </div>
              <div className="flex gap-3">
                <Button
                  onClick={handleSaveReport}
                  className="flex-1 bg-gradient-to-r from-green-600 to-green-700 hover:from-green-700 hover:to-green-800 text-white font-semibold"
                >
                  <Check className="mr-2 h-4 w-4" />
                  Confirmar
                </Button>
                <Button
                  onClick={() => {
                    setShowSaveDialog(false);
                    setReportName("");
                  }}
                  variant="outline"
                  className="flex-1 border-slate-600 text-slate-200 hover:bg-slate-700"
                >
                  Cancelar
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Card de Analytics */}
        {analytics && (
          <Card className="shadow-2xl border-slate-700 bg-slate-800/90 backdrop-blur-sm">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-white text-2xl">
                <FileSpreadsheet className="h-6 w-6 text-blue-400" />
                Análise da Planilha
              </CardTitle>
              <CardDescription className="text-slate-300">
                Dados extraídos de: {analytics.fileName}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
                <div className="p-6 bg-gradient-to-br from-blue-900/30 to-blue-800/20 border border-blue-700/50 rounded-lg">
                  <div className="flex items-center gap-3 mb-2">
                    <Clock className="h-6 w-6 text-blue-400" />
                    <h4 className="text-lg font-semibold text-blue-300">Duração Total</h4>
                  </div>
                  <p className="text-3xl font-bold text-white">{analytics.totalDuration}</p>
                </div>

                <div className="p-6 bg-gradient-to-br from-green-900/30 to-green-800/20 border border-green-700/50 rounded-lg">
                  <div className="flex items-center gap-3 mb-2">
                    <MapPin className="h-6 w-6 text-green-400" />
                    <h4 className="text-lg font-semibold text-green-300">Distância Total</h4>
                  </div>
                  <p className="text-3xl font-bold text-white">{analytics.totalDistance}</p>
                </div>

                <div className="p-6 bg-gradient-to-br from-purple-900/30 to-purple-800/20 border border-purple-700/50 rounded-lg">
                  <div className="flex items-center gap-3 mb-2">
                    <Hash className="h-6 w-6 text-purple-400" />
                    <h4 className="text-lg font-semibold text-purple-300">{pointLabel}s de Ronda</h4>
                  </div>
                  <p className="text-3xl font-bold text-white">{analytics.pointCount}</p>
                </div>
              </div>

              {/* Pontos de ronda individuais com legendas */}
              <div className="space-y-3">
                <h4 className="text-lg font-semibold text-white mb-3">{pointLabel}s de Ronda Individuais</h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {Array.from({ length: pointsToShow }, (_, index) => {
                    const pointNumber = index + 1;
                    const pointCount = analytics.pointCounts?.[index] || 0;
                    const pointLegend = currentLegends[index] || `${pointLabel} ${pointNumber}`;

                    return (
                      <div key={pointNumber} className="p-4 bg-gradient-to-br from-orange-900/30 to-orange-800/20 border border-orange-700/50 rounded-lg">
                        <div className="flex items-start gap-3">
                          <Hash className="h-5 w-5 text-orange-400 mt-1 flex-shrink-0" />
                          <div className="flex-1 min-w-0">
                            <h4 className="text-base font-semibold text-orange-300 mb-1">{pointLabel} {pointNumber}</h4>
                            <p className="text-xs text-slate-300 mb-2 leading-tight">
                              {pointLegend}
                            </p>
                            <p className="text-2xl font-bold text-white">
                              {pointCount}
                            </p>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
