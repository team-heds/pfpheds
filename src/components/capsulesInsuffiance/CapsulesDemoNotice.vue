<template>
  <div class="capsules-demo-notice" role="note">
    <i class="pi pi-exclamation-triangle" aria-hidden="true"></i>
    <p>
      <strong>Contenu de démonstration.</strong>
      Les cas, valeurs et réponses sont fictifs et n’ont pas été validés par l’équipe enseignante.
      Ne pas s’en servir pour réviser ni pour la pratique.
    </p>
  </div>
</template>

<style scoped>
.capsules-demo-notice {
  display: flex;
  align-items: flex-start;
  gap: 0.75rem;
  margin-bottom: 1rem;
  padding: 0.75rem 1rem;
  border: 1px solid var(--surface-border);
  border-left: 4px solid #f59e0b;
  border-radius: 8px;
  background: var(--surface-card);
  color: var(--text-color);
}
.capsules-demo-notice p {
  margin: 0;
  line-height: 1.5;
}
.capsules-demo-notice i {
  margin-top: 0.2rem;
  color: #f59e0b;
}
</style>
