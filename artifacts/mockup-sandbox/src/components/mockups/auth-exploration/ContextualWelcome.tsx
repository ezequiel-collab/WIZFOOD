import React, { useState } from 'react';
import { Leaf, TrendingDown, Scale, Dumbbell, Hand, ChevronLeft, Eye, EyeOff } from 'lucide-react';
import './_group.css';

type ContextType = 'fresh' | 'invite' | 'returning';
type AuthMode = 'login' | 'register';
type Goal = 'lose' | 'maintain' | 'gain' | null;

export function ContextualWelcome() {
  const [context, setContext] = useState<ContextType>('fresh');
  const [mode, setMode] = useState<AuthMode>('register');
  const [selectedGoal, setSelectedGoal] = useState<Goal>(null);
  const [role, setRole] = useState<'user' | 'nutritionist'>('user');
  const [showPassword, setShowPassword] = useState(false);

  // For visual transition handling
  const [isTransitioning, setIsTransitioning] = useState(false);

  const handleContextChange = (newContext: ContextType) => {
    setIsTransitioning(true);
    setTimeout(() => {
      setContext(newContext);
      if (newContext === 'returning') setMode('login');
      else setMode('register');
      setSelectedGoal(null);
      setIsTransitioning(false);
    }, 300);
  };

  const handleGoalSelect = (goal: Goal) => {
    setIsTransitioning(true);
    setTimeout(() => {
      setSelectedGoal(goal);
      setMode('register');
      setIsTransitioning(false);
    }, 300);
  };

  const resetGoal = () => {
    setIsTransitioning(true);
    setTimeout(() => {
      setSelectedGoal(null);
      setIsTransitioning(false);
    }, 300);
  };

  const toggleMode = () => {
    setIsTransitioning(true);
    setTimeout(() => {
      setMode(mode === 'login' ? 'register' : 'login');
      setIsTransitioning(false);
    }, 300);
  };

  const getGoalLabel = (goal: Goal) => {
    switch (goal) {
      case 'lose': return 'Perder peso';
      case 'maintain': return 'Mantenerme';
      case 'gain': return 'Ganar músculo';
      default: return '';
    }
  };

  return (
    <div className="min-h-screen bg-[#101614] flex flex-col items-center justify-center p-4 sm:p-6 md:p-8 font-sans text-[#F2F5F4] relative">
      
      {/* Demo Toolbar */}
      <div className="absolute top-4 left-0 right-0 flex justify-center gap-2 z-50">
        <button 
          onClick={() => handleContextChange('fresh')}
          className={`px-3 py-1.5 rounded-full text-xs font-medium transition-colors ${context === 'fresh' ? 'bg-[#5ACB99] text-[#101614]' : 'bg-[#1F352E] text-[#A8B5B0] hover:bg-[#28473D]'}`}
          data-testid="demo-context-fresh"
        >
          Nuevo
        </button>
        <button 
          onClick={() => handleContextChange('invite')}
          className={`px-3 py-1.5 rounded-full text-xs font-medium transition-colors ${context === 'invite' ? 'bg-[#5ACB99] text-[#101614]' : 'bg-[#1F352E] text-[#A8B5B0] hover:bg-[#28473D]'}`}
          data-testid="demo-context-invite"
        >
          Invitado
        </button>
        <button 
          onClick={() => handleContextChange('returning')}
          className={`px-3 py-1.5 rounded-full text-xs font-medium transition-colors ${context === 'returning' ? 'bg-[#5ACB99] text-[#101614]' : 'bg-[#1F352E] text-[#A8B5B0] hover:bg-[#28473D]'}`}
          data-testid="demo-context-returning"
        >
          Regresa
        </button>
      </div>

      <div className="w-full max-w-md mx-auto relative pt-12">
        
        {/* Logo Area */}
        <div className="flex flex-col items-center mb-8">
          <div className="w-12 h-12 rounded-xl bg-[#1B2C26] flex items-center justify-center mb-4 border border-[#0E2019] shadow-lg shadow-[#101614]/50">
            <Leaf className="w-6 h-6 text-[#5ACB99]" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-[#F2F5F4]">WizFood</h1>
          {context !== 'invite' && (
            <p className="text-[#A8B5B0] text-sm mt-1 font-medium">Nutrición inteligente y adaptable</p>
          )}
        </div>

        {/* Dynamic Context Container */}
        <div className={`transition-all duration-400 ease-[cubic-bezier(0.4,0,0.2,1)] ${isTransitioning ? 'opacity-0 scale-95 translate-y-2' : 'opacity-100 scale-100 translate-y-0'}`}>
          
          {/* ========================================================= */}
          {/* CONTEXT: FRESH (ORGANIC VISITOR) */}
          {/* ========================================================= */}
          {context === 'fresh' && !selectedGoal && mode === 'register' && (
            <div className="flex flex-col gap-6" data-testid="fresh-goals-step">
              <div className="text-center mb-2">
                <h2 className="text-2xl font-semibold text-[#F2F5F4]">¿Cuál es tu objetivo?</h2>
                <p className="text-[#7F8F89] mt-2 text-sm">Personalizaremos tu experiencia según lo que busques.</p>
              </div>

              <div className="flex flex-col gap-3">
                <button 
                  onClick={() => handleGoalSelect('lose')}
                  className="w-full bg-[#1B2C26] hover:bg-[#1F352E] border border-[#0E2019] hover:border-[#28473D] rounded-xl p-5 flex items-center gap-4 transition-all group"
                  data-testid="goal-lose"
                >
                  <div className="w-12 h-12 rounded-full bg-[#16221E] flex items-center justify-center group-hover:bg-[#101614] transition-colors">
                    <TrendingDown className="w-6 h-6 text-[#5ACB99]" />
                  </div>
                  <div className="text-left flex-1">
                    <h3 className="text-[#DDE5E2] font-semibold text-lg">Perder peso</h3>
                    <p className="text-[#7F8F89] text-sm mt-0.5">Quemar grasa de forma saludable</p>
                  </div>
                </button>

                <button 
                  onClick={() => handleGoalSelect('maintain')}
                  className="w-full bg-[#1B2C26] hover:bg-[#1F352E] border border-[#0E2019] hover:border-[#28473D] rounded-xl p-5 flex items-center gap-4 transition-all group"
                  data-testid="goal-maintain"
                >
                  <div className="w-12 h-12 rounded-full bg-[#16221E] flex items-center justify-center group-hover:bg-[#101614] transition-colors">
                    <Scale className="w-6 h-6 text-[#5ACB99]" />
                  </div>
                  <div className="text-left flex-1">
                    <h3 className="text-[#DDE5E2] font-semibold text-lg">Mantenerme</h3>
                    <p className="text-[#7F8F89] text-sm mt-0.5">Mejorar hábitos y energía</p>
                  </div>
                </button>

                <button 
                  onClick={() => handleGoalSelect('gain')}
                  className="w-full bg-[#1B2C26] hover:bg-[#1F352E] border border-[#0E2019] hover:border-[#28473D] rounded-xl p-5 flex items-center gap-4 transition-all group"
                  data-testid="goal-gain"
                >
                  <div className="w-12 h-12 rounded-full bg-[#16221E] flex items-center justify-center group-hover:bg-[#101614] transition-colors">
                    <Dumbbell className="w-6 h-6 text-[#5ACB99]" />
                  </div>
                  <div className="text-left flex-1">
                    <h3 className="text-[#DDE5E2] font-semibold text-lg">Ganar músculo</h3>
                    <p className="text-[#7F8F89] text-sm mt-0.5">Aumentar masa muscular</p>
                  </div>
                </button>
              </div>
              
              <div className="mt-4 text-center">
                <button onClick={toggleMode} className="text-[#7F8F89] hover:text-[#DDE5E2] text-sm font-medium transition-colors">
                  ¿Ya tienes cuenta? Inicia sesión
                </button>
              </div>
            </div>
          )}

          {/* ========================================================= */}
          {/* SHARED FORM (REGISTER OR LOGIN) */}
          {/* ========================================================= */}
          {((context === 'fresh' && (selectedGoal || mode === 'login')) || context === 'invite' || context === 'returning') && (
            <div className="bg-[#16221E] rounded-2xl border border-[#0E2019] p-6 sm:p-8 shadow-2xl relative overflow-hidden" data-testid="auth-card">
              
              {/* Contextual Headers */}
              {context === 'invite' && (
                <>
                  <div className="absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-[#5ACB99] to-[#1FA56E]"></div>
                  <div className="text-center mb-8">
                    <h2 className="text-xl font-semibold text-[#F2F5F4] flex items-center justify-center gap-2">
                      Dra. María García te invita
                    </h2>
                    <p className="text-[#A8B5B0] text-sm mt-2">
                      Completá tu registro para comenzar tu plan nutricional personalizado
                    </p>
                  </div>
                </>
              )}

              {context === 'returning' && (
                <div className="text-center mb-8">
                  <div className="mx-auto w-16 h-16 bg-[#1B2C26] border border-[#28473D] rounded-full flex items-center justify-center mb-4">
                    <span className="text-[#5ACB99] text-2xl font-semibold">M</span>
                  </div>
                  <h2 className="text-2xl font-semibold text-[#F2F5F4] flex items-center justify-center gap-2">
                    Bienvenido de vuelta <Hand className="w-6 h-6 text-[#5ACB99]" />
                  </h2>
                </div>
              )}

              {context === 'fresh' && selectedGoal && mode === 'register' && (
                <div className="mb-6">
                  <button onClick={resetGoal} className="flex items-center gap-1 text-[#7F8F89] hover:text-[#DDE5E2] text-sm mb-4 transition-colors">
                    <ChevronLeft className="w-4 h-4" /> Volver
                  </button>
                  <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#1B2C26] border border-[#28473D] mb-4">
                    <span className="text-xs text-[#5ACB99] font-medium">Objetivo: {getGoalLabel(selectedGoal)}</span>
                  </div>
                  <h2 className="text-xl font-semibold text-[#F2F5F4]">Gran elección. Creá tu cuenta para empezar.</h2>
                </div>
              )}

              {context === 'fresh' && mode === 'login' && (
                <div className="text-center mb-8">
                  <h2 className="text-2xl font-semibold text-[#F2F5F4]">Iniciar sesión</h2>
                  <p className="text-[#A8B5B0] text-sm mt-2">Ingresá tus credenciales para continuar</p>
                </div>
              )}

              {/* Form Area */}
              <form className="flex flex-col gap-4" onSubmit={e => e.preventDefault()}>
                
                {/* Role Selector (Only on Register, not on Invite) */}
                {mode === 'register' && context !== 'invite' && (
                  <div className="flex bg-[#101614] p-1 rounded-xl mb-2">
                    <button
                      type="button"
                      onClick={() => setRole('user')}
                      className={`flex-1 py-2 text-sm font-medium rounded-lg transition-all ${role === 'user' ? 'bg-[#1F352E] text-[#F2F5F4] shadow-sm' : 'text-[#7F8F89] hover:text-[#A8B5B0]'}`}
                    >
                      Usuario
                    </button>
                    <button
                      type="button"
                      onClick={() => setRole('nutritionist')}
                      className={`flex-1 py-2 text-sm font-medium rounded-lg transition-all ${role === 'nutritionist' ? 'bg-[#1F352E] text-[#F2F5F4] shadow-sm' : 'text-[#7F8F89] hover:text-[#A8B5B0]'}`}
                    >
                      Nutricionista
                    </button>
                  </div>
                )}

                {/* Email Input */}
                <div className="space-y-1.5">
                  <label className="text-sm font-medium text-[#DDE5E2] ml-1">Correo electrónico</label>
                  <input 
                    type="email" 
                    placeholder="ejemplo@correo.com"
                    defaultValue={context === 'invite' ? 'maria@ejemplo.com' : ''}
                    readOnly={context === 'invite'}
                    className={`w-full h-14 bg-[#101614] border rounded-xl px-4 text-[#F2F5F4] outline-none transition-all placeholder:text-[#5C6B66] ${context === 'invite' ? 'border-[#0E2019] text-[#7F8F89] cursor-not-allowed' : 'border-[#1B2C26] focus:border-[#5ACB99] focus:ring-1 focus:ring-[#7FE0B6]'}`}
                  />
                </div>

                {/* Name Input (Register Only) */}
                {mode === 'register' && (
                  <div className="space-y-1.5">
                    <label className="text-sm font-medium text-[#DDE5E2] ml-1">Nombre completo</label>
                    <input 
                      type="text" 
                      placeholder="Tu nombre"
                      className="w-full h-14 bg-[#101614] border border-[#1B2C26] rounded-xl px-4 text-[#F2F5F4] outline-none focus:border-[#5ACB99] focus:ring-1 focus:ring-[#7FE0B6] transition-all placeholder:text-[#5C6B66]"
                    />
                  </div>
                )}

                {/* Password Input */}
                <div className="space-y-1.5">
                  <label className="text-sm font-medium text-[#DDE5E2] ml-1">Contraseña</label>
                  <div className="relative">
                    <input 
                      type={showPassword ? 'text' : 'password'} 
                      placeholder="••••••••"
                      className="w-full h-14 bg-[#101614] border border-[#1B2C26] rounded-xl pl-4 pr-12 text-[#F2F5F4] outline-none focus:border-[#5ACB99] focus:ring-1 focus:ring-[#7FE0B6] transition-all placeholder:text-[#5C6B66]"
                    />
                    <button 
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-4 top-1/2 -translate-y-1/2 text-[#7F8F89] hover:text-[#DDE5E2] transition-colors"
                    >
                      {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                    </button>
                  </div>
                </div>

                {/* Forgot Password (Login Only) */}
                {mode === 'login' && (
                  <div className="flex justify-end mt-1">
                    <button type="button" className="text-sm font-medium text-[#5ACB99] hover:text-[#7FE0B6] transition-colors">
                      ¿Olvidaste tu contraseña?
                    </button>
                  </div>
                )}

                {/* Submit Button */}
                <button 
                  type="submit"
                  className="w-full h-14 mt-4 bg-[#5ACB99] hover:bg-[#45B887] active:bg-[#349E73] text-[#101614] font-semibold rounded-xl transition-all shadow-lg shadow-[#5ACB99]/10"
                >
                  {mode === 'login' ? 'Entrar' : 'Registrarme'}
                </button>
                
                {/* Terms (Register Only) */}
                {mode === 'register' && (
                  <p className="text-xs text-center text-[#7F8F89] mt-3">
                    Al registrarte, aceptas nuestros <a href="#" className="text-[#A8B5B0] hover:text-[#DDE5E2] underline">Términos</a> y <a href="#" className="text-[#A8B5B0] hover:text-[#DDE5E2] underline">Privacidad</a>.
                  </p>
                )}
              </form>

              {/* Toggle Mode Footer (Not for invite or returning contexts) */}
              {(context === 'fresh' || context === 'returning') && (
                <div className="mt-8 pt-6 border-t border-[#1B2C26] text-center">
                  <p className="text-[#A8B5B0] text-sm">
                    {mode === 'login' ? '¿No tienes cuenta?' : '¿Ya tienes cuenta?'}
                    <button 
                      onClick={toggleMode}
                      className="ml-2 font-semibold text-[#5ACB99] hover:text-[#7FE0B6] transition-colors"
                    >
                      {mode === 'login' ? 'Regístrate' : 'Inicia sesión'}
                    </button>
                  </p>
                </div>
              )}
              
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
