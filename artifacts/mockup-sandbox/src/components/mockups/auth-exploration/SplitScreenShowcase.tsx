import React, { useState, useEffect } from 'react';
import { CalendarDays, TrendingUp, Trophy, Leaf, Eye, EyeOff, ChevronRight } from 'lucide-react';
import './_group.css';

const VALUE_PROPS = [
  {
    icon: CalendarDays,
    title: "Planes nutricionales personalizados",
    description: "Adaptados a tu estilo de vida y objetivos específicos."
  },
  {
    icon: TrendingUp,
    title: "Seguimiento en tiempo real",
    description: "Visualiza tu progreso y ajusta tus metas día a día."
  },
  {
    icon: Trophy,
    title: "Gamificación y logros",
    description: "Mantén la motivación con recompensas y desafíos."
  }
];

export function SplitScreenShowcase() {
  const [isLogin, setIsLogin] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [role, setRole] = useState<'user' | 'nutritionist'>('user');
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    const interval = setInterval(() => {
      setActiveIndex((current) => (current + 1) % VALUE_PROPS.length);
    }, 3000);
    return () => clearInterval(interval);
  }, []);

  return (
    <div className="min-h-screen bg-[#101614] flex flex-col font-sans text-[#F2F5F4] relative selection:bg-[#5ACB99] selection:text-[#101614]">
      {/* Hero Section (Top 35%) */}
      <div className="relative flex-none h-[35vh] min-h-[280px] bg-gradient-to-b from-[#0D1210] to-[#101614] flex flex-col justify-center items-center px-6 overflow-hidden border-b border-[#0E2019]">
        {/* Logo area */}
        <div className="absolute top-6 left-6 flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-[#5ACB99] to-[#1FA56E] flex items-center justify-center shadow-[0_0_15px_rgba(90,203,153,0.3)]">
            <Leaf className="w-5 h-5 text-[#101614]" />
          </div>
          <span className="font-bold text-xl tracking-tight text-[#F2F5F4]">WizFood</span>
        </div>

        {/* Value Props Carousel */}
        <div className="relative w-full max-w-md h-32 mt-8">
          {VALUE_PROPS.map((prop, index) => {
            const Icon = prop.icon;
            const isActive = index === activeIndex;
            return (
              <div
                key={index}
                className={`absolute inset-0 flex flex-col items-center text-center transition-all duration-700 ease-in-out ${
                  isActive 
                    ? 'opacity-100 translate-y-0 pointer-events-auto z-10' 
                    : 'opacity-0 translate-y-4 pointer-events-none z-0'
                }`}
              >
                <div className="w-12 h-12 rounded-2xl bg-[#1B2C26] flex items-center justify-center mb-4 border border-[#0E2019] shadow-lg">
                  <Icon className="w-6 h-6 text-[#5ACB99]" />
                </div>
                <h2 className="text-lg font-semibold text-[#DDE5E2] mb-1">{prop.title}</h2>
                <p className="text-sm text-[#A8B5B0] max-w-[280px] leading-relaxed">{prop.description}</p>
              </div>
            );
          })}
        </div>
        
        {/* Carousel Indicators */}
        <div className="absolute bottom-6 flex gap-2">
          {VALUE_PROPS.map((_, index) => (
            <div 
              key={index}
              className={`h-1.5 rounded-full transition-all duration-500 ${
                index === activeIndex ? 'w-6 bg-[#5ACB99]' : 'w-1.5 bg-[#1F352E]'
              }`}
            />
          ))}
        </div>
      </div>

      {/* Form Section */}
      <div className="flex-1 flex flex-col px-6 py-8 sm:px-12 sm:justify-center max-w-md w-full mx-auto">
        <div className="mb-8">
          <h1 className="text-2xl font-bold text-[#F2F5F4] mb-2">
            {isLogin ? 'Bienvenido de nuevo' : 'Crea tu cuenta'}
          </h1>
          <p className="text-[#A8B5B0] text-sm">Nutrición inteligente y adaptable</p>
        </div>

        <div className="bg-[#16221E] rounded-xl border border-[#0E2019] p-6 shadow-xl relative overflow-hidden">
          {/* Subtle top highlight */}
          <div className="absolute top-0 left-0 right-0 h-[1px] bg-gradient-to-r from-transparent via-[#5ACB99]/20 to-transparent"></div>
          
          <form className="space-y-5" onSubmit={(e) => e.preventDefault()}>
            {!isLogin && (
              <div className="space-y-4 animate-in fade-in slide-in-from-top-4 duration-300">
                <div className="flex p-1 bg-[#101614] rounded-xl border border-[#0E2019]">
                  <button
                    type="button"
                    onClick={() => setRole('user')}
                    className={`flex-1 py-2.5 text-sm font-medium rounded-lg transition-all ${
                      role === 'user' 
                        ? 'bg-[#1F352E] text-[#F2F5F4] shadow-sm' 
                        : 'text-[#A8B5B0] hover:text-[#DDE5E2]'
                    }`}
                    data-testid="role-user-btn"
                  >
                    Usuario
                  </button>
                  <button
                    type="button"
                    onClick={() => setRole('nutritionist')}
                    className={`flex-1 py-2.5 text-sm font-medium rounded-lg transition-all ${
                      role === 'nutritionist' 
                        ? 'bg-[#1F352E] text-[#F2F5F4] shadow-sm' 
                        : 'text-[#A8B5B0] hover:text-[#DDE5E2]'
                    }`}
                    data-testid="role-nutri-btn"
                  >
                    Nutricionista
                  </button>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-[#A8B5B0] ml-1">Nombre completo</label>
                  <input
                    type="text"
                    placeholder="Tu nombre"
                    className="w-full h-14 bg-[#1B2C26] border border-[#0E2019] rounded-xl px-4 text-[#F2F5F4] placeholder:text-[#5C6B66] focus:outline-none focus:border-[#5ACB99] focus:ring-1 focus:ring-[#5ACB99] transition-all"
                    data-testid="name-input"
                  />
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[#A8B5B0] ml-1">Correo electrónico</label>
              <input
                type="email"
                placeholder="ejemplo@correo.com"
                className="w-full h-14 bg-[#1B2C26] border border-[#0E2019] rounded-xl px-4 text-[#F2F5F4] placeholder:text-[#5C6B66] focus:outline-none focus:border-[#5ACB99] focus:ring-1 focus:ring-[#5ACB99] transition-all"
                data-testid="email-input"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between items-center ml-1">
                <label className="text-xs font-medium text-[#A8B5B0]">Contraseña</label>
                {isLogin && (
                  <button type="button" className="text-xs text-[#5ACB99] hover:text-[#7FE0B6] transition-colors" data-testid="forgot-password-link">
                    ¿Olvidaste tu contraseña?
                  </button>
                )}
              </div>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  placeholder="••••••••"
                  className="w-full h-14 bg-[#1B2C26] border border-[#0E2019] rounded-xl pl-4 pr-12 text-[#F2F5F4] placeholder:text-[#5C6B66] focus:outline-none focus:border-[#5ACB99] focus:ring-1 focus:ring-[#5ACB99] transition-all"
                  data-testid="password-input"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-4 top-1/2 -translate-y-1/2 text-[#7F8F89] hover:text-[#DDE5E2] transition-colors"
                  data-testid="toggle-password-btn"
                >
                  {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              className="w-full h-14 mt-6 bg-[#5ACB99] hover:bg-[#45B887] active:bg-[#349E73] text-[#101614] font-semibold rounded-xl transition-all flex items-center justify-center gap-2 group"
              data-testid="submit-btn"
            >
              {isLogin ? 'Entrar' : 'Registrarme'}
              <ChevronRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
            </button>
          </form>
        </div>

        <div className="mt-8 text-center pb-8">
          <button
            onClick={() => setIsLogin(!isLogin)}
            className="text-sm text-[#A8B5B0] hover:text-[#F2F5F4] transition-colors"
            data-testid="toggle-mode-btn"
          >
            {isLogin ? '¿No tienes cuenta? Regístrate' : '¿Ya tienes cuenta? Inicia sesión'}
          </button>
        </div>
      </div>
    </div>
  );
}
