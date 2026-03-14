import React, { useState } from 'react';
import { Heart, Users, ArrowLeft, Leaf, Eye, EyeOff } from 'lucide-react';
import './_group.css';

type Role = 'patient' | 'nutritionist' | null;
type Mode = 'login' | 'register';

export function RoleFirstEntry() {
  const [selectedRole, setSelectedRole] = useState<Role>(null);
  const [mode, setMode] = useState<Mode>('login');
  const [showPassword, setShowPassword] = useState(false);
  const [isAnimating, setIsAnimating] = useState(false);

  const handleRoleSelect = (role: Role) => {
    setIsAnimating(true);
    setTimeout(() => {
      setSelectedRole(role);
      setMode('login'); // Default to login on select
      setIsAnimating(false);
    }, 300);
  };

  const handleBack = () => {
    setIsAnimating(true);
    setTimeout(() => {
      setSelectedRole(null);
      setIsAnimating(false);
    }, 300);
  };

  return (
    <div className="min-h-screen bg-[#101614] text-[#F2F5F4] font-sans flex flex-col items-center justify-center p-6 relative overflow-hidden">
      
      {/* Dynamic Header */}
      <div 
        className={`w-full max-w-md transition-all duration-500 ease-in-out z-10 ${
          selectedRole ? 'opacity-0 translate-y-[-20px] pointer-events-none absolute' : 'opacity-100 translate-y-0'
        }`}
      >
        <div className="flex flex-col items-center text-center mb-10">
          <div className="w-16 h-16 rounded-2xl bg-[#16221E] border border-[#0E2019] flex items-center justify-center mb-6 shadow-lg">
            <Leaf className="w-8 h-8 text-[#5ACB99]" />
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-[#F2F5F4] mb-3">WizFood</h1>
          <p className="text-[#A8B5B0] text-lg">Nutrición inteligente y adaptable</p>
        </div>

        {/* Pathway Selection */}
        <div className="flex flex-col sm:flex-row gap-4 w-full">
          {/* Patient Card */}
          <button
            onClick={() => handleRoleSelect('patient')}
            data-testid="select-patient-btn"
            className="flex-1 group text-left relative overflow-hidden rounded-xl bg-gradient-to-br from-[#1B2C26] to-[#16221E] border-l-4 border-l-[#5ACB99] border-y border-r border-y-[#0E2019] border-r-[#0E2019] p-6 transition-all duration-300 hover:shadow-xl hover:translate-y-[-2px] hover:border-r-[#1F352E] hover:border-y-[#1F352E]"
          >
            <div className="absolute inset-0 bg-[#5ACB99] opacity-0 group-hover:opacity-5 transition-opacity" />
            <div className="w-12 h-12 rounded-xl bg-[#1F352E] flex items-center justify-center mb-4 text-[#5ACB99]">
              <Heart className="w-6 h-6" />
            </div>
            <h2 className="text-xl font-semibold text-[#DDE5E2] mb-2">Soy paciente</h2>
            <p className="text-[#7F8F89] text-sm leading-relaxed">
              Comenzá tu viaje nutricional
            </p>
          </button>

          {/* Nutritionist Card */}
          <button
            onClick={() => handleRoleSelect('nutritionist')}
            data-testid="select-nutritionist-btn"
            className="flex-1 group text-left relative overflow-hidden rounded-xl bg-gradient-to-br from-[#16221E] to-[#1B2C26] border-l-4 border-l-[#45B887] border-y border-r border-y-[#0E2019] border-r-[#0E2019] p-6 transition-all duration-300 hover:shadow-xl hover:translate-y-[-2px] hover:border-r-[#1F352E] hover:border-y-[#1F352E]"
          >
            <div className="absolute inset-0 bg-[#45B887] opacity-0 group-hover:opacity-5 transition-opacity" />
            <div className="w-12 h-12 rounded-xl bg-[#1F352E] flex items-center justify-center mb-4 text-[#45B887]">
              <Users className="w-6 h-6" />
            </div>
            <h2 className="text-xl font-semibold text-[#DDE5E2] mb-2">Soy nutricionista</h2>
            <p className="text-[#7F8F89] text-sm leading-relaxed">
              Gestioná tus clientes y planes
            </p>
          </button>
        </div>
      </div>

      {/* Auth Form Area */}
      <div 
        className={`w-full max-w-md transition-all duration-500 ease-in-out ${
          selectedRole && !isAnimating ? 'opacity-100 translate-x-0' : 'opacity-0 translate-x-[40px] pointer-events-none absolute'
        }`}
      >
        <button 
          onClick={handleBack}
          data-testid="back-btn"
          className="flex items-center text-[#A8B5B0] hover:text-[#5ACB99] transition-colors mb-8 group"
        >
          <ArrowLeft className="w-5 h-5 mr-2 group-hover:-translate-x-1 transition-transform" />
          <span className="text-sm font-medium">Volver a selección</span>
        </button>

        <div className="mb-8">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-10 h-10 rounded-xl bg-[#16221E] border border-[#0E2019] flex items-center justify-center">
              <Leaf className="w-5 h-5 text-[#5ACB99]" />
            </div>
            <span className="text-xl font-bold text-[#F2F5F4]">WizFood</span>
          </div>
          
          <h2 className="text-3xl font-bold tracking-tight text-[#F2F5F4] mb-2">
            {selectedRole === 'patient' 
              ? 'Bienvenido a tu plan personalizado' 
              : 'Accede a tu panel profesional'}
          </h2>
          <p className="text-[#A8B5B0]">
            {mode === 'login' ? 'Ingresá tus datos para continuar' : 'Completá los datos para crear tu cuenta'}
          </p>
        </div>

        <form className="space-y-4" onSubmit={e => e.preventDefault()}>
          {mode === 'register' && (
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-[#DDE5E2]">Nombre completo</label>
              <input
                type="text"
                placeholder="Juan Pérez"
                data-testid="name-input"
                className="w-full h-14 bg-[#16221E] border border-[#0E2019] rounded-xl px-4 text-[#F2F5F4] placeholder:text-[#7F8F89] focus:outline-none focus:border-[#5ACB99] focus:ring-1 focus:ring-[#5ACB99] transition-all"
              />
            </div>
          )}

          {mode === 'register' && (
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-[#DDE5E2]">Rol de cuenta</label>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  data-testid="role-patient"
                  onClick={() => setSelectedRole('patient')}
                  className={`h-14 rounded-xl border flex items-center justify-center font-medium transition-all ${
                    selectedRole === 'patient'
                      ? 'bg-[#1B2C26] border-[#5ACB99] text-[#5ACB99]'
                      : 'bg-[#16221E] border-[#0E2019] text-[#7F8F89] hover:bg-[#1F352E]'
                  }`}
                >
                  Usuario
                </button>
                <button
                  type="button"
                  data-testid="role-nutritionist"
                  onClick={() => setSelectedRole('nutritionist')}
                  className={`h-14 rounded-xl border flex items-center justify-center font-medium transition-all ${
                    selectedRole === 'nutritionist'
                      ? 'bg-[#1B2C26] border-[#5ACB99] text-[#5ACB99]'
                      : 'bg-[#16221E] border-[#0E2019] text-[#7F8F89] hover:bg-[#1F352E]'
                  }`}
                >
                  Nutricionista
                </button>
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <label className="text-sm font-medium text-[#DDE5E2]">Correo electrónico</label>
            <input
              type="email"
              placeholder="tu@email.com"
              data-testid="email-input"
              className="w-full h-14 bg-[#16221E] border border-[#0E2019] rounded-xl px-4 text-[#F2F5F4] placeholder:text-[#7F8F89] focus:outline-none focus:border-[#5ACB99] focus:ring-1 focus:ring-[#5ACB99] transition-all"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-sm font-medium text-[#DDE5E2]">Contraseña</label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                placeholder="••••••••"
                data-testid="password-input"
                className="w-full h-14 bg-[#16221E] border border-[#0E2019] rounded-xl px-4 text-[#F2F5F4] placeholder:text-[#7F8F89] focus:outline-none focus:border-[#5ACB99] focus:ring-1 focus:ring-[#5ACB99] transition-all pr-12"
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

          {mode === 'login' && (
            <div className="flex justify-end pt-1">
              <button 
                type="button" 
                className="text-sm font-medium text-[#5ACB99] hover:text-[#45B887] transition-colors"
                data-testid="forgot-password-link"
              >
                ¿Olvidaste tu contraseña?
              </button>
            </div>
          )}

          <button
            type="submit"
            data-testid="submit-btn"
            className="w-full h-14 bg-[#5ACB99] hover:bg-[#45B887] active:bg-[#349E73] text-[#101614] rounded-xl font-bold text-lg mt-4 transition-colors"
          >
            {mode === 'login' ? 'Entrar' : 'Registrarme'}
          </button>
        </form>

        <div className="mt-8 text-center">
          <p className="text-[#A8B5B0] text-sm">
            {mode === 'login' ? '¿No tienes cuenta?' : '¿Ya tienes cuenta?'}{' '}
            <button
              onClick={() => setMode(mode === 'login' ? 'register' : 'login')}
              data-testid="toggle-mode-btn"
              className="font-semibold text-[#5ACB99] hover:text-[#45B887] transition-colors"
            >
              {mode === 'login' ? 'Regístrate' : 'Inicia sesión'}
            </button>
          </p>
        </div>
      </div>
    </div>
  );
}
