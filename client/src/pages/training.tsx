import { useLocation } from 'wouter';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Dumbbell, ChevronLeft, Construction } from 'lucide-react';

export default function TrainingPage() {
  const [, setLocation] = useLocation();

  return (
    <div className="space-y-5 animate-in slide-in-from-bottom-4 duration-500 pb-24">
      <div className="flex items-center gap-3">
        <Button
          variant="ghost"
          size="icon"
          className="shrink-0 rounded-xl"
          onClick={() => setLocation('/')}
          data-testid="button-back"
        >
          <ChevronLeft className="w-5 h-5" />
        </Button>
        <h2 className="text-2xl font-bold tracking-tight">Mi entrenamiento</h2>
      </div>

      <Card className="bg-card border border-border" data-testid="card-training-placeholder">
        <CardContent className="p-8 flex flex-col items-center text-center space-y-4">
          <div className="w-16 h-16 rounded-2xl bg-primary/15 flex items-center justify-center">
            <Dumbbell className="w-8 h-8 text-primary" />
          </div>
          <div className="space-y-2">
            <h3 className="text-lg font-semibold">Próximamente</h3>
            <p className="text-sm text-muted-foreground max-w-[280px]">
              Tu rutina de ejercicios personalizada estará disponible muy pronto. Estamos preparando algo increíble para vos.
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs text-muted-foreground pt-2">
            <Construction className="w-4 h-4" />
            <span>En desarrollo</span>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
