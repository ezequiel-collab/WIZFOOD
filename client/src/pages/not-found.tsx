import { Card, CardContent } from "@/components/ui/card";
import { AlertCircle } from "lucide-react";

export default function NotFound() {
  return (
    <div className="min-h-screen w-full flex items-center justify-center bg-background p-6">
      <Card className="w-full max-w-md bg-card border border-border rounded-xl">
        <CardContent className="pt-6 text-center space-y-4">
          <AlertCircle className="h-10 w-10 text-primary mx-auto" />
          <h1 className="text-2xl font-bold text-foreground" data-testid="text-not-found-title">Página no encontrada</h1>
          <p className="text-sm text-muted-foreground">
            La página que buscás no existe o fue movida.
          </p>
          <a
            href="/"
            className="inline-block px-4 py-2 bg-primary text-primary-foreground rounded-xl text-sm font-medium"
            data-testid="link-go-home"
          >
            Volver al inicio
          </a>
        </CardContent>
      </Card>
    </div>
  );
}
